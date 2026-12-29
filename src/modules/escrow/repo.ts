import { db } from "@/lib/db";

export async function getOrderEscrow(orderId: string) {
  return db.order.findUnique({
    where: { id: orderId },
    include: {
      escrowAccount: {
        include: { funding: true, entries: { orderBy: { createdAt: "asc" } } },
      },
    },
  });
}

export async function listAdminLedger() {
  const [entries, balance, ledgerTotals] = await Promise.all([
    db.escrowLedgerEntry.findMany({
      where: { type: { not: "HOLD" } },
      orderBy: { createdAt: "desc" },
      take: 500,
      include: {
        escrowAccount: {
          include: {
            order: {
              include: {
                rfq: { include: { industryOrg: { select: { name: true } } } },
                umkmOrg: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    db.escrowAccount.aggregate({ _sum: { balance: true } }),
    db.escrowLedgerEntry.groupBy({
      by: ["type"],
      _sum: { amount: true },
    }),
  ]);
  const sumFor = (type: string) =>
    ledgerTotals.find((row) => row.type === type)?._sum.amount ?? BigInt(0);
  return {
    entries,
    totalHeld: balance._sum.balance ?? BigInt(0),
    totals: {
      deposit: sumFor("FUND_IN"),
      released: sumFor("RELEASE"),
      commission: sumFor("FEE"),
      refunded: sumFor("REFUND"),
    },
  };
}

export async function fundEscrowInDb(input: {
  orderId: string;
  amount: bigint;
  deadlineAt: Date;
  actorId?: string | null;
}) {
  return db.$transaction(
    async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: { escrowAccount: { include: { funding: true } } },
      });
      if (!order?.escrowAccount)
        throw new Error("Escrow account tidak ditemukan");
      const funding = order.escrowAccount.funding[0];
      if (funding?.status === "FUNDED") return order.escrowAccount;
      if (new Date() > input.deadlineAt) {
        await tx.order.update({
          where: { id: input.orderId },
          data: { status: "CANCELLED", escrowStatus: "EXPIRED" },
        });
        await tx.funding.upsert({
          where: { escrowAccountId: order.escrowAccount.id },
          create: {
            escrowAccountId: order.escrowAccount.id,
            amount: input.amount,
            status: "EXPIRED",
            deadlineAt: input.deadlineAt,
          },
          update: { status: "EXPIRED" },
        });
        throw new Error("Batas waktu pendanaan telah lewat");
      }

      await tx.escrowLedgerEntry.createMany({
        data: [
          {
            escrowAccountId: order.escrowAccount.id,
            type: "FUND_IN",
            amount: input.amount,
            balanceBefore: BigInt(0),
            balanceAfter: input.amount,
            idempotencyKey: `fund:${input.orderId}`,
            createdBy: input.actorId ?? null,
          },
          {
            escrowAccountId: order.escrowAccount.id,
            type: "HOLD",
            amount: input.amount,
            balanceBefore: input.amount,
            balanceAfter: input.amount,
            idempotencyKey: `hold:${input.orderId}`,
            createdBy: input.actorId ?? null,
          },
        ],
        skipDuplicates: true,
      });
      await tx.escrowAccount.update({
        where: { id: order.escrowAccount.id },
        data: { balance: input.amount },
      });
      await tx.funding.upsert({
        where: { escrowAccountId: order.escrowAccount.id },
        create: {
          escrowAccountId: order.escrowAccount.id,
          amount: input.amount,
          status: "FUNDED",
          deadlineAt: input.deadlineAt,
          fundedAt: new Date(),
        },
        update: {
          status: "FUNDED",
          amount: input.amount,
          deadlineAt: input.deadlineAt,
          fundedAt: new Date(),
        },
      });
      await tx.order.update({
        where: { id: input.orderId },
        data: { status: "CONFIRMED", escrowStatus: "FUNDED" },
      });
      return tx.escrowAccount.findUnique({
        where: { id: order.escrowAccount.id },
        include: { entries: true, funding: true },
      });
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function getPayoutAccount(organizationId: string) {
  return db.payoutAccount.findFirst({ where: { organizationId } });
}

export async function releaseStageOneInDb(input: {
  orderId: string;
  commissionPercent: number;
  actorId?: string | null;
}) {
  return db.$transaction(
    async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: {
          rfq: { select: { releaseTerms: true } },
          escrowAccount: true,
          milestones: { orderBy: { sequence: "asc" } },
        },
      });
      if (!order?.escrowAccount) {
        throw new Error("Escrow account tidak ditemukan");
      }
      if (order.escrowStatus === "DISPUTED") {
        throw new Error("Dana escrow sedang dibekukan karena sengketa");
      }
      if (order.escrowStatus !== "FUNDED") {
        throw new Error(
          `Rilis tahap 1 hanya dapat dilakukan saat dana berstatus FUNDED (saat ini: ${order.escrowStatus})`
        );
      }

      const materialMilestone = order.milestones.find(
        (m) => m.stage === "BAHAN_TIBA"
      );
      if (
        materialMilestone &&
        materialMilestone.status === "PENDING" &&
        !materialMilestone.completedAt
      ) {
        throw new Error(
          "Mitra UMKM belum melaporkan progres pada milestone BAHAN_TIBA."
        );
      }

      const rawTerms =
        order.rfq?.releaseTerms && typeof order.rfq.releaseTerms === "object"
          ? (order.rfq.releaseTerms as Record<string, unknown>)
          : null;
      const rawStage1 = Number(rawTerms?.stage1Percent);
      const stage1Percent =
        Number.isInteger(rawStage1) && rawStage1 >= 10 && rawStage1 <= 70
          ? rawStage1
          : 30;
      const stage1Gross =
        (order.totalAmount * BigInt(stage1Percent)) / BigInt(100);
      if (
        stage1Gross <= BigInt(0) ||
        order.escrowAccount.balance < stage1Gross
      ) {
        throw new Error(
          `Saldo escrow tidak mencukupi untuk rilis tahap 1 (${stage1Percent}%)`
        );
      }

      const commission =
        (stage1Gross * BigInt(input.commissionPercent)) / BigInt(100);
      const payout = stage1Gross - commission;
      const balanceBefore = order.escrowAccount.balance;
      const balanceAfter = balanceBefore - stage1Gross;

      // Claim secara atomik agar idempoten
      const claimed = await tx.order.updateMany({
        where: {
          id: input.orderId,
          escrowStatus: "FUNDED",
          status: { in: ["CONFIRMED", "MATERIAL_READY"] },
        },
        data: { status: "MATERIAL_READY", escrowStatus: "PARTIALLY_RELEASED" },
      });
      if (claimed.count !== 1) {
        throw new Error("Order sedang diproses atau sudah dirilis tahap 1");
      }

      await tx.escrowLedgerEntry.createMany({
        data: [
          {
            escrowAccountId: order.escrowAccount.id,
            type: "RELEASE",
            amount: payout,
            balanceBefore,
            balanceAfter: balanceBefore - payout,
            referenceId: `stage1:${input.orderId}`,
            idempotencyKey: `stage1-release:${input.orderId}`,
            createdBy: input.actorId ?? null,
          },
          {
            escrowAccountId: order.escrowAccount.id,
            type: "FEE",
            amount: commission,
            balanceBefore: balanceBefore - payout,
            balanceAfter,
            referenceId: `stage1:${input.orderId}`,
            idempotencyKey: `stage1-fee:${input.orderId}`,
            createdBy: input.actorId ?? null,
          },
        ],
        skipDuplicates: true,
      });

      await tx.escrowAccount.update({
        where: { id: order.escrowAccount.id },
        data: { balance: balanceAfter },
      });

      const firstMilestone = order.milestones.find(
        (m) => m.stage === "BAHAN_TIBA"
      );
      if (firstMilestone) {
        await tx.orderMilestone.update({
          where: { id: firstMilestone.id },
          data: { status: "RELEASED", completedAt: new Date() },
        });
      }

      return {
        stage1Percent,
        grossAmount: stage1Gross,
        commission,
        payout,
        remainingBalance: balanceAfter,
      };
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function upsertPayoutAccount(
  organizationId: string,
  input: { bank: string; accountNumber: string; ownerName: string }
) {
  const existing = await db.payoutAccount.findFirst({
    where: { organizationId },
  });
  if (existing) {
    return db.payoutAccount.update({ where: { id: existing.id }, data: input });
  }
  return db.payoutAccount.create({ data: { organizationId, ...input } });
}
