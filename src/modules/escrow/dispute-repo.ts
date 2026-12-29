import { db } from "@/lib/db";
import { addBusinessDays } from "@/lib/business-days";
import { aggregateOrderGroupStatus } from "@/modules/orders/rules";
import { Prisma } from "@prisma/client";
import { commissionOnGrossAmount, validateSplitAmounts } from "./dispute-rules";

type Resolution = "RELEASE_FULL" | "REFUND_FULL" | "SPLIT" | "REWORK_FIRST";

async function writeAudit(
  tx: Prisma.TransactionClient,
  entityId: string,
  action: string,
  actorId: string | null,
  details: Prisma.InputJsonObject
) {
  await tx.auditLog.create({
    data: { entity: "DISPUTE", entityId, action, actorId, details },
  });
}

async function updateOrderGroupStatus(
  tx: Prisma.TransactionClient,
  orderGroupId: string | null
) {
  if (!orderGroupId) return;
  const children = await tx.order.findMany({
    where: { orderGroupId },
    select: { status: true },
  });
  if (children.length === 0) return;
  await tx.orderGroup.update({
    where: { id: orderGroupId },
    data: {
      status: aggregateOrderGroupStatus(children.map((child) => child.status)),
    },
  });
}

export async function openDisputeInDb(input: {
  orderId: string;
  organizationId: string;
  reason: string;
  demand: string;
  description?: string;
  demandAmount?: bigint;
  claimWindowDays: number;
  now: Date;
}) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      include: {
        rfq: { select: { industryOrgId: true } },
        escrowAccount: true,
      },
    });
    if (!order?.escrowAccount)
      throw new Error("Order atau escrow tidak ditemukan");
    if (
      order.umkmOrgId !== input.organizationId &&
      order.rfq.industryOrgId !== input.organizationId
    ) {
      throw new Error("Hanya pihak terkait order yang dapat membuka sengketa");
    }

    if (
      order.escrowStatus === "RELEASED" ||
      order.escrowAccount.balance <= BigInt(0)
    ) {
      throw new Error(
        "Sengketa tidak dapat dibuka karena seluruh dana escrow telah dirilis (saldo Rp0)."
      );
    }
    const isWithinClaimWindow =
      order.receivedAt !== null &&
      input.now <= addBusinessDays(order.receivedAt, input.claimWindowDays);
    if (order.status === "COMPLETED" && !isWithinClaimWindow) {
      throw new Error("Jendela pengajuan sengketa telah berakhir");
    }
    if (order.escrowStatus === "DISPUTED") {
      throw new Error("Order sudah memiliki sengketa aktif");
    }
    const activeDispute = await tx.dispute.findFirst({
      where: { orderId: order.id, status: { not: "RESOLVED" } },
      select: { id: true },
    });
    if (activeDispute) throw new Error("Order sudah memiliki sengketa aktif");

    const dispute = await tx.dispute.create({
      data: {
        orderId: order.id,
        openedByOrgId: input.organizationId,
        reason: input.reason,
        demand: input.demand,
        description: input.description ?? null,
        demandAmount: input.demandAmount ?? null,
        frozenAmount: order.escrowAccount.balance,
        previousEscrowStatus: order.escrowStatus,
        responseDeadlineAt: new Date(input.now.getTime() + 72 * 60 * 60 * 1000),
        status: "WAITING_RESPONSE",
      },
    });
    const updated = await tx.order.updateMany({
      where: { id: order.id, escrowStatus: order.escrowStatus },
      data: { escrowStatus: "DISPUTED" },
    });
    if (updated.count !== 1) {
      throw new Error("Status escrow berubah saat sengketa dibuka");
    }
    await writeAudit(tx, dispute.id, "DISPUTE_OPENED", input.organizationId, {
      orderId: order.id,
      reason: input.reason,
      demand: input.demand,
      description: input.description ?? null,
      frozenAmount: order.escrowAccount.balance.toString(),
    });
    return dispute;
  });
}

export async function addDisputeEvidenceInDb(input: {
  disputeId: string;
  organizationId: string;
  fileUrl?: string;
  text?: string;
}) {
  if (!input.fileUrl && !input.text?.trim()) {
    throw new Error("Bukti harus berupa berkas atau keterangan");
  }
  return db.$transaction(async (tx) => {
    const dispute = await tx.dispute.findUnique({
      where: { id: input.disputeId },
      include: {
        order: { include: { rfq: { select: { industryOrgId: true } } } },
      },
    });
    if (!dispute || dispute.status === "RESOLVED") {
      throw new Error("Sengketa tidak ditemukan atau sudah ditutup");
    }
    const isBuyer = dispute.order.rfq.industryOrgId === input.organizationId;
    const isSupplier = dispute.order.umkmOrgId === input.organizationId;
    if (!isBuyer && !isSupplier) {
      throw new Error("Hanya pihak terkait order yang dapat mengirim bukti");
    }

    const evidence = await tx.disputeEvidence.create({
      data: {
        disputeId: dispute.id,
        organizationId: input.organizationId,
        fileUrl: input.fileUrl ?? null,
        text: input.text?.trim() || null,
      },
    });
    const status =
      input.organizationId !== dispute.openedByOrgId
        ? "UNDER_REVIEW"
        : dispute.status;
    await tx.dispute.update({
      where: { id: dispute.id },
      data: { status },
    });
    await writeAudit(
      tx,
      dispute.id,
      "DISPUTE_EVIDENCE_ADDED",
      input.organizationId,
      {
        evidenceId: evidence.id,
      }
    );
    return evidence;
  });
}

export async function decideDisputeInDb(input: {
  disputeId: string;
  actorId: string;
  actorRole: string;
  decision: Resolution;
  decisionReason: string;
  splitReleaseGross?: bigint;
  splitRefundAmount?: bigint;
  reworkDueAt?: Date;
  commissionPercent: number;
}) {
  if (input.actorRole !== "ADMIN") {
    throw new Error("Hanya admin yang dapat memutus sengketa");
  }
  if (!input.decisionReason.trim()) {
    throw new Error("Alasan keputusan wajib diisi");
  }

  return db.$transaction(
    async (tx) => {
      const dispute = await tx.dispute.findUnique({
        where: { id: input.disputeId },
        include: {
          order: {
            include: {
              escrowAccount: true,
              rfq: { select: { industryOrgId: true } },
            },
          },
        },
      });
      if (
        !dispute ||
        dispute.status === "RESOLVED" ||
        !dispute.order.escrowAccount
      ) {
        throw new Error("Sengketa tidak ditemukan atau sudah diputus");
      }
      const account = dispute.order.escrowAccount;
      if (account.balance !== dispute.frozenAmount) {
        throw new Error("Saldo escrow berubah sejak sengketa dibuka");
      }

      if (input.decision === "REWORK_FIRST") {
        if (!input.reworkDueAt || input.reworkDueAt <= new Date()) {
          throw new Error("Tenggat rework harus berada di masa depan");
        }
        await tx.order.update({
          where: { id: dispute.orderId },
          data: {
            status: "REWORK",
            escrowStatus: dispute.previousEscrowStatus,
            reworkDueAt: input.reworkDueAt,
          },
        });
        await tx.dispute.update({
          where: { id: dispute.id },
          data: {
            status: "RESOLVED",
            decision: input.decision,
            decisionReason: input.decisionReason.trim(),
            decidedByUserId: input.actorId,
            decidedAt: new Date(),
            reworkDueAt: input.reworkDueAt,
          },
        });
        await updateOrderGroupStatus(tx, dispute.order.orderGroupId);
        await writeAudit(tx, dispute.id, "DISPUTE_DECIDED", input.actorId, {
          decision: input.decision,
          reason: input.decisionReason.trim(),
          reworkDueAt: input.reworkDueAt.toISOString(),
        });
        return {
          disputeId: dispute.id,
          supplierOrgId: dispute.order.umkmOrgId,
          buyerOrgId: dispute.order.rfq.industryOrgId,
          releasedAmount: BigInt(0),
          refundedAmount: BigInt(0),
        };
      }

      let releaseGrossAmount = BigInt(0);
      let refundAmount = BigInt(0);
      if (input.decision === "RELEASE_FULL") {
        releaseGrossAmount = dispute.frozenAmount;
      } else if (input.decision === "REFUND_FULL") {
        refundAmount = dispute.frozenAmount;
      } else {
        releaseGrossAmount = input.splitReleaseGross ?? BigInt(-1);
        refundAmount = input.splitRefundAmount ?? BigInt(-1);
        const split = validateSplitAmounts(
          dispute.frozenAmount,
          releaseGrossAmount,
          refundAmount
        );
        if (!split.isValid)
          throw new Error(split.error ?? "Pembagian dana tidak valid");
      }

      const commission = commissionOnGrossAmount(
        releaseGrossAmount,
        input.commissionPercent
      );
      const payout = releaseGrossAmount - commission;
      let balance = dispute.frozenAmount;
      const entries = [];
      if (releaseGrossAmount > BigInt(0)) {
        entries.push({
          escrowAccountId: account.id,
          type: "RELEASE" as const,
          amount: payout,
          balanceBefore: balance,
          balanceAfter: balance - payout,
          referenceId: dispute.id,
          idempotencyKey: `dispute-release:${dispute.id}`,
          createdBy: input.actorId,
        });
        balance -= payout;
        entries.push({
          escrowAccountId: account.id,
          type: "FEE" as const,
          amount: commission,
          balanceBefore: balance,
          balanceAfter: balance - commission,
          referenceId: dispute.id,
          idempotencyKey: `dispute-fee:${dispute.id}`,
          createdBy: input.actorId,
        });
        balance -= commission;
      }
      if (refundAmount > BigInt(0)) {
        entries.push({
          escrowAccountId: account.id,
          type: "REFUND" as const,
          amount: refundAmount,
          balanceBefore: balance,
          balanceAfter: balance - refundAmount,
          referenceId: dispute.id,
          idempotencyKey: `dispute-refund:${dispute.id}`,
          createdBy: input.actorId,
        });
        balance -= refundAmount;
      }
      if (balance !== BigInt(0)) {
        throw new Error("Ledger tidak seimbang setelah keputusan sengketa");
      }

      const claimed = await tx.order.updateMany({
        where: {
          id: dispute.orderId,
          escrowStatus: "DISPUTED",
          escrowAccount: { is: { balance: dispute.frozenAmount } },
        },
        data: {
          status:
            refundAmount === dispute.frozenAmount ? "CANCELLED" : "COMPLETED",
          escrowStatus:
            releaseGrossAmount > BigInt(0) && refundAmount > BigInt(0)
              ? "PARTIALLY_REFUNDED"
              : refundAmount > BigInt(0)
                ? "REFUNDED"
                : "RELEASED",
        },
      });
      if (claimed.count !== 1) {
        throw new Error("Dana escrow berubah saat keputusan diproses");
      }
      await tx.escrowLedgerEntry.createMany({ data: entries });
      await tx.escrowAccount.update({
        where: { id: account.id },
        data: { balance: BigInt(0) },
      });
      await tx.dispute.update({
        where: { id: dispute.id },
        data: {
          status: "RESOLVED",
          decision: input.decision,
          splitCompensation:
            input.decision === "SPLIT" ? releaseGrossAmount : null,
          decisionReason: input.decisionReason.trim(),
          decidedByUserId: input.actorId,
          decidedAt: new Date(),
        },
      });
      await updateOrderGroupStatus(tx, dispute.order.orderGroupId);
      await writeAudit(tx, dispute.id, "DISPUTE_DECIDED", input.actorId, {
        decision: input.decision,
        reason: input.decisionReason.trim(),
        releaseGrossAmount: releaseGrossAmount.toString(),
        commission: commission.toString(),
        refundAmount: refundAmount.toString(),
      });
      return {
        disputeId: dispute.id,
        supplierOrgId: dispute.order.umkmOrgId,
        buyerOrgId: dispute.order.rfq.industryOrgId,
        releasedAmount: payout,
        refundedAmount: refundAmount,
      };
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function getOrderForDisputeEligibility(orderId: string) {
  return db.order.findUnique({
    where: { id: orderId },
    include: { rfq: { select: { industryOrgId: true } } },
  });
}

export async function listAdminDisputes() {
  return db.dispute.findMany({
    include: {
      order: {
        include: {
          rfq: {
            include: { industryOrg: { select: { id: true, name: true } } },
          },
          umkmOrg: { select: { id: true, name: true } },
          escrowAccount: { select: { balance: true } },
        },
      },
      evidence: { orderBy: { createdAt: "asc" } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
  });
}

export async function listOrganizationDisputes(organizationId: string) {
  return db.dispute.findMany({
    where: {
      order: {
        OR: [
          { umkmOrgId: organizationId },
          { rfq: { industryOrgId: organizationId } },
        ],
      },
    },
    include: {
      order: {
        include: {
          rfq: {
            select: { rfqNumber: true, title: true, industryOrgId: true },
          },
          umkmOrg: { select: { id: true, name: true } },
          escrowAccount: { select: { balance: true } },
        },
      },
      evidence: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
}
