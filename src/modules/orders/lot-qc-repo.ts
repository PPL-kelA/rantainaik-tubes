import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { commissionOnGrossAmount } from "@/modules/escrow/dispute-rules";
import { aggregateOrderGroupStatus } from "./rules";
import { calculatePartialAcceptance } from "./lot-qc-rules";

type CountMap = Record<string, number>;

function readCountMap(value: Prisma.JsonValue): CountMap {
  if (value === null || Array.isArray(value) || typeof value !== "object") {
    throw new Error("Data jumlah QC tidak valid");
  }
  const entries = Object.entries(value);
  if (
    entries.some(
      ([, quantity]) =>
        typeof quantity !== "number" ||
        !Number.isSafeInteger(quantity) ||
        quantity < 0
    )
  ) {
    throw new Error("Data jumlah QC tidak valid");
  }
  return Object.fromEntries(entries) as CountMap;
}

async function updateGroupStatus(
  tx: Prisma.TransactionClient,
  orderGroupId: string | null
) {
  if (!orderGroupId) return;
  const orders = await tx.order.findMany({
    where: { orderGroupId },
    select: { status: true },
  });
  if (!orders.length) return;
  await tx.orderGroup.update({
    where: { id: orderGroupId },
    data: {
      status: aggregateOrderGroupStatus(orders.map((order) => order.status)),
    },
  });
}

async function refundBalance(
  tx: Prisma.TransactionClient,
  orderId: string,
  escrowAccount: { id: string; balance: bigint },
  actorId: string,
  key: string
) {
  if (escrowAccount.balance === BigInt(0)) return;
  const updated = await tx.escrowAccount.updateMany({
    where: { id: escrowAccount.id, balance: escrowAccount.balance },
    data: { balance: BigInt(0) },
  });
  if (updated.count !== 1)
    throw new Error("Saldo escrow berubah saat lot diproses");
  await tx.escrowLedgerEntry.create({
    data: {
      escrowAccountId: escrowAccount.id,
      type: "REFUND",
      amount: escrowAccount.balance,
      balanceBefore: escrowAccount.balance,
      balanceAfter: BigInt(0),
      referenceId: orderId,
      idempotencyKey: `${key}:${orderId}`,
      createdBy: actorId,
    },
  });
}

async function assertIndustryLotFailure(
  tx: Prisma.TransactionClient,
  orderId: string,
  industryOrgId: string
) {
  const order = await tx.order.findFirst({
    where: {
      id: orderId,
      rfq: { industryOrgId },
      status: { in: ["QC_FAILED", "REWORK"] },
      orderGroupId: { not: null },
    },
    include: {
      escrowAccount: true,
      rfqLot: true,
      rfq: { select: { rfqNumber: true } },
      qcRecords: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!order?.escrowAccount || !order.rfqLot) {
    throw new Error("Sub-order lot tidak berada pada alur QC gagal/rework");
  }
  const dispute = await tx.dispute.findFirst({
    where: { orderId, status: { not: "RESOLVED" } },
    select: { id: true },
  });
  if (dispute || order.escrowStatus === "DISPUTED") {
    throw new Error("Lot dengan sengketa aktif tidak dapat diproses");
  }
  return order;
}

export async function cancelFailedLotInDb(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
}) {
  return db.$transaction(
    async (tx) => {
      const order = await assertIndustryLotFailure(
        tx,
        input.orderId,
        input.industryOrgId
      );
      const account = order.escrowAccount;
      if (!account) throw new Error("Escrow lot tidak ditemukan");
      await refundBalance(
        tx,
        order.id,
        account,
        input.actorId,
        "lot-cancel-refund"
      );
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          status: order.status,
          escrowStatus: { not: "DISPUTED" },
        },
        data: {
          status: "CANCELLED",
          escrowStatus:
            account.balance > BigInt(0)
              ? order.escrowStatus === "PARTIALLY_RELEASED"
                ? "PARTIALLY_REFUNDED"
                : "REFUNDED"
              : order.escrowStatus,
        },
      });
      if (updated.count !== 1)
        throw new Error("Status lot berubah saat pembatalan");
      await updateGroupStatus(tx, order.orderGroupId);
      await tx.auditLog.create({
        data: {
          entity: "ORDER",
          entityId: order.id,
          action: "FAILED_LOT_CANCELLED",
          actorId: input.actorId,
          details: {
            lotId: order.rfqLotId,
            remainingRefund: account.balance.toString(),
          },
        },
      });
      return {
        orderId: order.id,
        supplierOrgId: order.umkmOrgId,
        refundAmount: account.balance,
      };
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function acceptPartialLotInDb(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
  commissionPercent: number;
}) {
  return db.$transaction(
    async (tx) => {
      const order = await assertIndustryLotFailure(
        tx,
        input.orderId,
        input.industryOrgId
      );
      const account = order.escrowAccount;
      if (!account) throw new Error("Escrow lot tidak ditemukan");
      const qc = order.qcRecords[0];
      if (!qc) throw new Error("Catatan QC lot tidak ditemukan");
      const acceptedBySize = readCountMap(qc.acceptedBySize);
      const rejectedBySize = readCountMap(qc.rejectedBySize);
      const accepted = Object.values(acceptedBySize).reduce(
        (sum, qty) => sum + qty,
        0
      );
      const rejected = Object.values(rejectedBySize).reduce(
        (sum, qty) => sum + qty,
        0
      );
      if (accepted === 0) {
        throw new Error(
          "Tidak ada jumlah diterima; batalkan lot atau ajukan sengketa"
        );
      }
      const settlement = calculatePartialAcceptance(
        account.balance,
        accepted,
        rejected
      );
      const commission = commissionOnGrossAmount(
        settlement.releaseGrossAmount,
        input.commissionPercent
      );
      const payout = settlement.releaseGrossAmount - commission;
      const escrowStatus =
        settlement.refundAmount > BigInt(0) ? "PARTIALLY_REFUNDED" : "RELEASED";
      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          status: order.status,
          escrowStatus: { not: "DISPUTED" },
          escrowAccount: { is: { balance: account.balance } },
        },
        data: { status: "COMPLETED", escrowStatus },
      });
      if (claimed.count !== 1) throw new Error("Saldo atau status lot berubah");
      const balanceUpdate = await tx.escrowAccount.updateMany({
        where: { id: account.id, balance: account.balance },
        data: { balance: BigInt(0) },
      });
      if (balanceUpdate.count !== 1) throw new Error("Saldo escrow berubah");

      let balance = account.balance;
      const entries = [];
      if (settlement.releaseGrossAmount > BigInt(0)) {
        entries.push({
          escrowAccountId: account.id,
          type: "RELEASE" as const,
          amount: payout,
          balanceBefore: balance,
          balanceAfter: balance - payout,
          referenceId: qc.id,
          idempotencyKey: `lot-partial-release:${qc.id}`,
          createdBy: input.actorId,
        });
        balance -= payout;
        entries.push({
          escrowAccountId: account.id,
          type: "FEE" as const,
          amount: commission,
          balanceBefore: balance,
          balanceAfter: balance - commission,
          referenceId: qc.id,
          idempotencyKey: `lot-partial-fee:${qc.id}`,
          createdBy: input.actorId,
        });
        balance -= commission;
      }
      if (settlement.refundAmount > BigInt(0)) {
        entries.push({
          escrowAccountId: account.id,
          type: "REFUND" as const,
          amount: settlement.refundAmount,
          balanceBefore: balance,
          balanceAfter: balance - settlement.refundAmount,
          referenceId: qc.id,
          idempotencyKey: `lot-partial-refund:${qc.id}`,
          createdBy: input.actorId,
        });
        balance -= settlement.refundAmount;
      }
      if (balance !== BigInt(0)) throw new Error("Ledger lot tidak seimbang");
      await tx.escrowLedgerEntry.createMany({ data: entries });
      await updateGroupStatus(tx, order.orderGroupId);
      await tx.auditLog.create({
        data: {
          entity: "ORDER",
          entityId: order.id,
          action: "FAILED_LOT_PARTIALLY_ACCEPTED",
          actorId: input.actorId,
          details: {
            acceptedQuantity: accepted,
            rejectedQuantity: rejected,
            releaseGrossAmount: settlement.releaseGrossAmount.toString(),
            refundAmount: settlement.refundAmount.toString(),
            commission: commission.toString(),
          } as Prisma.InputJsonObject,
        },
      });
      return {
        ...settlement,
        commission,
        payout,
        supplierOrgId: order.umkmOrgId,
      };
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function activateBackupLotInDb(input: {
  orderId: string;
  industryOrgId: string;
  backupQuotationLotId: string;
  actorId: string;
}) {
  return db.$transaction(
    async (tx) => {
      const order = await assertIndustryLotFailure(
        tx,
        input.orderId,
        input.industryOrgId
      );
      const account = order.escrowAccount;
      const lot = order.rfqLot;
      if (!account || !lot)
        throw new Error("Data escrow atau lot tidak ditemukan");
      const backup = await tx.quotationLot.findFirst({
        where: {
          id: input.backupQuotationLotId,
          rfqLotId: lot.id,
          status: "BACKUP",
        },
        include: {
          quotation: {
            include: { umkmOrg: { select: { id: true, name: true } } },
          },
        },
      });
      if (!backup)
        throw new Error("Penawaran cadangan untuk lot ini tidak ditemukan");
      const lotDetails = await tx.rfqLot.findUnique({ where: { id: lot.id } });
      if (!lotDetails) throw new Error("Data lot tidak ditemukan");

      await refundBalance(
        tx,
        order.id,
        account,
        input.actorId,
        "lot-backup-refund"
      );
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "FAILED",
          escrowStatus:
            account.balance > BigInt(0)
              ? order.escrowStatus === "PARTIALLY_RELEASED"
                ? "PARTIALLY_REFUNDED"
                : "REFUNDED"
              : order.escrowStatus,
        },
      });
      await tx.quotationLot.update({
        where: { id: backup.id },
        data: { status: "WON" },
      });
      await tx.quotationLot.updateMany({
        where: {
          quotationId: order.quotationId,
          rfqLotId: lot.id,
          status: "WON",
        },
        data: { status: "REJECTED" },
      });

      const totalAmount = backup.unitPrice * BigInt(lotDetails.qtyTotal);
      const replacement = await tx.order.create({
        data: {
          orderNumber: `PO-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          rfqId: order.rfqId,
          quotationId: backup.quotationId,
          rfqLotId: lot.id,
          orderGroupId: order.orderGroupId,
          umkmOrgId: backup.quotation.umkmOrgId,
          totalAmount,
          snapshot: {
            rfqNumber: order.rfq.rfqNumber,
            lotName: lot.name,
            unitPrice: backup.unitPrice.toString(),
            backupForOrderId: order.id,
          },
          status: "AWAITING_FUNDING",
          escrowStatus: "AWAITING_FUNDING",
          targetDeliveryAt:
            lotDetails.targetDeliveryDate ?? order.targetDeliveryAt,
          milestones: {
            create: [
              "BAHAN_TIBA",
              "START_CUTTING",
              "START_SEWING",
              "QC_INTERNAL",
              "SIAP_KIRIM",
            ].map((stage, index) => ({
              stage,
              sequence: index + 1,
              status: "PENDING",
              dueAt: lotDetails.targetDeliveryDate ?? order.targetDeliveryAt,
            })),
          },
          escrowAccount: { create: { balance: BigInt(0) } },
        },
      });
      await updateGroupStatus(tx, order.orderGroupId);
      await tx.auditLog.create({
        data: {
          entity: "ORDER",
          entityId: order.id,
          action: "BACKUP_LOT_ACTIVATED",
          actorId: input.actorId,
          details: {
            replacementOrderId: replacement.id,
            backupQuotationLotId: backup.id,
            refundAmount: account.balance.toString(),
          },
        },
      });
      return {
        failedOrderId: order.id,
        failedSupplierOrgId: order.umkmOrgId,
        replacementOrderId: replacement.id,
      };
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function listBackupQuotationLots(rfqLotId: string) {
  const backups = await db.quotationLot.findMany({
    where: { rfqLotId, status: "BACKUP" },
    include: {
      quotation: { include: { umkmOrg: { select: { name: true } } } },
    },
    orderBy: [{ score: "desc" }, { id: "asc" }],
  });
  const lot = await db.rfqLot.findUnique({
    where: { id: rfqLotId },
    select: { qtyTotal: true },
  });
  if (!lot && backups.length)
    throw new Error("Data lot cadangan tidak ditemukan");
  return backups.map((backup) => ({
    id: backup.id,
    supplierName: backup.quotation.umkmOrg.name,
    totalAmount: (backup.unitPrice * BigInt(lot?.qtyTotal ?? 0)).toString(),
  }));
}
