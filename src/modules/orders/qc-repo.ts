import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { aggregateOrderGroupStatus } from "./rules";
import type { QcInput } from "./qc-rules";

async function releaseStageTwoInTransaction(
  tx: Prisma.TransactionClient,
  orderId: string,
  qcRecordId: string,
  actorId: string,
  prefetchedCommissionPercent?: number
) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { escrowAccount: true },
  });
  if (!order?.escrowAccount) throw new Error("Escrow account tidak ditemukan");
  if (order.escrowStatus === "DISPUTED") {
    throw new Error("Dana escrow sedang dibekukan karena sengketa");
  }
  if (order.escrowAccount.balance <= BigInt(0)) {
    throw new Error("Tidak ada saldo escrow tahap 2 untuk dirilis");
  }
  const allowedStatuses = qcRecordId.startsWith("auto-")
    ? ["RECEIVED" as const]
    : (["QC_PASSED", "QC_PASSED_WITH_NOTES"] as const);
  const orderClaim = await tx.order.updateMany({
    where: {
      id: orderId,
      escrowStatus: { not: "DISPUTED" },
      status: { in: [...allowedStatuses] },
    },
    data: { status: "COMPLETED", escrowStatus: "RELEASED" },
  });
  if (orderClaim.count !== 1) {
    throw new Error("Order berubah atau sengketa aktif saat proses rilis");
  }

  const commissionPercent =
    prefetchedCommissionPercent ??
    (await tx.platformConfig.findUnique({ where: { id: "default" } }))
      ?.commissionPercent;
  if (commissionPercent == null) {
    throw new Error("Konfigurasi komisi tidak tersedia");
  }

  const grossAmount = order.escrowAccount.balance;
  const commission = (grossAmount * BigInt(commissionPercent)) / BigInt(100);
  const payout = grossAmount - commission;
  const updated = await tx.escrowAccount.updateMany({
    where: { id: order.escrowAccount.id, balance: grossAmount },
    data: { balance: BigInt(0) },
  });
  if (updated.count !== 1) {
    throw new Error("Saldo escrow berubah saat proses rilis");
  }

  await tx.escrowLedgerEntry.createMany({
    data: [
      {
        escrowAccountId: order.escrowAccount.id,
        type: "RELEASE",
        amount: payout,
        balanceBefore: grossAmount,
        balanceAfter: grossAmount - payout,
        referenceId: qcRecordId,
        idempotencyKey: `qc-release:${qcRecordId}`,
        createdBy: actorId,
      },
      {
        escrowAccountId: order.escrowAccount.id,
        type: "FEE",
        amount: commission,
        balanceBefore: grossAmount - payout,
        balanceAfter: BigInt(0),
        referenceId: qcRecordId,
        idempotencyKey: `qc-fee:${qcRecordId}`,
        createdBy: actorId,
      },
    ],
  });
  if (order.orderGroupId) {
    const subOrders = await tx.order.findMany({
      where: { orderGroupId: order.orderGroupId },
      select: { status: true },
    });
    await tx.orderGroup.update({
      where: { id: order.orderGroupId },
      data: {
        status: aggregateOrderGroupStatus(
          subOrders.map((subOrder) => subOrder.status)
        ),
      },
    });
  }

  return { grossAmount, commission, payout };
}

export async function saveQcRecordInDb(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
  qc: QcInput;
  rejectRate: number;
}) {
  const commissionConfig = await db.platformConfig.findUnique({
    where: { id: "default" },
    select: { commissionPercent: true },
  });

  return db.$transaction(
    async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: input.orderId,
          rfq: { industryOrgId: input.industryOrgId },
        },
        include: { qcRecords: { select: { id: true }, take: 1 } },
      });
      if (!order) throw new Error("Order tidak ditemukan");
      if (order.status !== "RECEIVED" && order.status !== "REWORK") {
        throw new Error("QC hanya dapat dicatat setelah barang diterima");
      }

      const activeDispute = await tx.dispute.findFirst({
        where: { orderId: order.id, status: { not: "RESOLVED" } },
        select: { id: true },
      });
      if (activeDispute)
        throw new Error("QC tidak dapat diproses saat sengketa aktif");

      const record = await tx.qcRecord.create({
        data: {
          orderId: order.id,
          result: input.qc.result,
          acceptedBySize: input.qc.acceptedBySize,
          rejectedBySize: input.qc.rejectedBySize,
          note: input.qc.note ?? null,
          evidenceUrls: input.qc.evidenceUrls,
          isReinspection: order.status === "REWORK",
          createdByUserId: input.actorId,
          defects: {
            create: input.qc.defects.map((defect) => ({
              size: defect.size,
              type: defect.type,
              quantity: defect.quantity,
            })),
          },
        },
        include: { defects: true },
      });

      const totalRejected = Object.values(input.qc.rejectedBySize).reduce(
        (sum, qty) => sum + (Number(qty) || 0),
        0
      );
      const shouldHoldForRework =
        input.qc.result === "FAILED" ||
        (input.qc.result === "PASSED_WITH_NOTES" && totalRejected > 0);

      if (shouldHoldForRework) {
        const nextStatus =
          input.qc.result === "FAILED" ? "QC_FAILED" : "REWORK";
        const reworkDue =
          order.reworkDueAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: nextStatus,
            rejectRate: input.rejectRate,
            ...(nextStatus === "REWORK" ? { reworkDueAt: reworkDue } : {}),
          },
        });

        // Tambahkan milestone dinamis 6, 7, 8 khusus saat ada barang reject/gagal
        const existingStages = await tx.orderMilestone.findMany({
          where: { orderId: order.id },
          select: { stage: true, sequence: true },
        });
        const stageSet = new Set(existingStages.map((m) => m.stage));
        let nextSeq =
          existingStages.reduce((max, m) => Math.max(max, m.sequence), 0) + 1;
        const toCreate: Array<{
          orderId: string;
          stage: string;
          sequence: number;
          status: "PENDING";
          dueAt: Date;
        }> = [];
        if (
          !stageSet.has("RETUR_DARI_INDUSTRI") &&
          !stageSet.has("RETUR_PERBAIKAN")
        ) {
          toCreate.push({
            orderId: order.id,
            stage: "RETUR_DARI_INDUSTRI",
            sequence: nextSeq++,
            status: "PENDING",
            dueAt: reworkDue,
          });
        }
        if (!stageSet.has("PROSES_REWORK_UMKM")) {
          toCreate.push({
            orderId: order.id,
            stage: "PROSES_REWORK_UMKM",
            sequence: nextSeq++,
            status: "PENDING",
            dueAt: reworkDue,
          });
        }
        if (!stageSet.has("KIRIM_PERBAIKAN")) {
          toCreate.push({
            orderId: order.id,
            stage: "KIRIM_PERBAIKAN",
            sequence: nextSeq++,
            status: "PENDING",
            dueAt: reworkDue,
          });
        }
        if (toCreate.length > 0) {
          await tx.orderMilestone.createMany({ data: toCreate });
        }

        return { record, release: null, supplierOrgId: order.umkmOrgId };
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          status:
            input.qc.result === "PASSED" ? "QC_PASSED" : "QC_PASSED_WITH_NOTES",
          rejectRate: input.rejectRate,
        },
      });
      const release = await releaseStageTwoInTransaction(
        tx,
        order.id,
        record.id,
        input.actorId,
        commissionConfig?.commissionPercent
      );
      return { record, release, supplierOrgId: order.umkmOrgId };
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function confirmOrderReceiptInDb(input: {
  orderId: string;
  industryOrgId: string;
}) {
  const now = new Date();
  const order = await db.order.findFirst({
    where: {
      id: input.orderId,
      rfq: { industryOrgId: input.industryOrgId },
      status: "SHIPPED",
      receivedAt: null,
    },
    select: { targetDeliveryAt: true },
  });
  if (!order) throw new Error("Order tidak siap dikonfirmasi penerimaannya");

  const updated = await db.order.updateMany({
    where: {
      id: input.orderId,
      rfq: { industryOrgId: input.industryOrgId },
      status: "SHIPPED",
      receivedAt: null,
    },
    data: {
      status: "RECEIVED",
      receivedAt: now,
      actualDeliveryAt: now,
      onTimeDelivery: now <= order.targetDeliveryAt,
    },
  });
  if (updated.count !== 1) {
    throw new Error("Order tidak siap dikonfirmasi penerimaannya");
  }
  return { receivedAt: now };
}

export async function setReworkDeadlineInDb(input: {
  orderId: string;
  industryOrgId: string;
  dueAt: Date;
}) {
  const existing = await db.order.findFirst({
    where: {
      id: input.orderId,
      rfq: { industryOrgId: input.industryOrgId },
    },
    select: { status: true, escrowStatus: true },
  });
  if (!existing) {
    throw new Error("Order tidak ditemukan");
  }
  if (existing.escrowStatus === "DISPUTED") {
    throw new Error(
      "Order sedang dalam sengketa aktif. Permintaan rework menunggu keputusan mediasi Admin."
    );
  }
  if (existing.status !== "QC_FAILED") {
    throw new Error("Order tidak memiliki hasil QC gagal");
  }

  const updated = await db.order.updateMany({
    where: {
      id: input.orderId,
      rfq: { industryOrgId: input.industryOrgId },
      status: "QC_FAILED",
      escrowStatus: { not: "DISPUTED" },
    },
    data: { status: "REWORK", reworkDueAt: input.dueAt },
  });
  if (updated.count !== 1) {
    throw new Error("Status order berubah saat meminta perbaikan");
  }
}

export async function releaseAutoConfirmedQc(orderId: string) {
  return db.$transaction(
    async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          status: "RECEIVED",
          escrowStatus: { not: "DISPUTED" },
        },
        include: { qcRecords: { select: { id: true }, take: 1 } },
      });
      if (!order || order.qcRecords.length) {
        throw new Error("Order tidak memenuhi syarat konfirmasi QC otomatis");
      }

      const activeDispute = await tx.dispute.findFirst({
        where: { orderId, status: { not: "RESOLVED" } },
        select: { id: true },
      });
      if (activeDispute) {
        throw new Error("Dana escrow sedang dibekukan karena sengketa");
      }

      return releaseStageTwoInTransaction(
        tx,
        orderId,
        `auto-${orderId}`,
        "SYSTEM"
      );
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function listAutoConfirmableQcOrders(receivedBefore: Date) {
  return db.order.findMany({
    where: {
      status: "RECEIVED",
      receivedAt: { lte: receivedBefore },
      escrowStatus: { not: "DISPUTED" },
      qcRecords: { none: {} },
      disputes: { none: { status: { not: "RESOLVED" } } },
    },
    select: { id: true },
    orderBy: { receivedAt: "asc" },
  });
}
