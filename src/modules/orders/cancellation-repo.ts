import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { aggregateOrderGroupStatus } from "./rules";
import { calculateCancellationSettlement } from "./cancellation-rules";

export async function cancelOrderBeforeMaterialInDb(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
  cancellationFeePercent: number;
}) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: input.orderId, rfq: { industryOrgId: input.industryOrgId } },
      include: {
        rfq: { select: { industryOrgId: true } },
        escrowAccount: true,
        milestones: {
          where: { stage: "BAHAN_TIBA" },
          select: { status: true },
        },
      },
    });
    if (!order) throw new Error("Order tidak ditemukan");
    if (order.status !== "AWAITING_FUNDING" && order.status !== "CONFIRMED") {
      throw new Error(
        "Pembatalan setelah bahan tiba atau produksi berjalan harus diajukan sebagai sengketa"
      );
    }
    if (
      order.milestones.some(
        (milestone) =>
          milestone.status !== "PENDING" && milestone.status !== "CANCELLED"
      )
    ) {
      throw new Error("Bahan sudah tiba; ajukan pembatalan melalui sengketa");
    }
    const activeDispute = await tx.dispute.findFirst({
      where: { orderId: order.id, status: { not: "RESOLVED" } },
      select: { id: true },
    });
    if (activeDispute) throw new Error("Order memiliki sengketa aktif");

    const balance = order.escrowAccount?.balance ?? BigInt(0);
    if (balance > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error("Saldo order melebihi batas perhitungan pembatalan");
    }
    const settlement = calculateCancellationSettlement({
      scenario: "BUYER_BEFORE_MATERIAL",
      orderAmount: Number(order.totalAmount),
      escrowBalance: Number(balance),
      cancellationFeePercent: input.cancellationFeePercent,
    });
    if (order.escrowAccount && balance > BigInt(0)) {
      const updated = await tx.escrowAccount.updateMany({
        where: { id: order.escrowAccount.id, balance },
        data: { balance: BigInt(0) },
      });
      if (updated.count !== 1)
        throw new Error("Saldo escrow berubah saat pembatalan");

      let ledgerBalance = balance;
      if (settlement.administrationFee > 0) {
        const fee = BigInt(settlement.administrationFee);
        await tx.escrowLedgerEntry.create({
          data: {
            escrowAccountId: order.escrowAccount.id,
            type: "FEE",
            amount: fee,
            balanceBefore: ledgerBalance,
            balanceAfter: ledgerBalance - fee,
            referenceId: order.id,
            idempotencyKey: `cancel-fee:${order.id}`,
            createdBy: input.actorId,
          },
        });
        ledgerBalance -= fee;
      }
      if (settlement.refundAmount > 0) {
        const refund = BigInt(settlement.refundAmount);
        await tx.escrowLedgerEntry.create({
          data: {
            escrowAccountId: order.escrowAccount.id,
            type: "REFUND",
            amount: refund,
            balanceBefore: ledgerBalance,
            balanceAfter: ledgerBalance - refund,
            referenceId: order.id,
            idempotencyKey: `cancel-refund:${order.id}`,
            createdBy: input.actorId,
          },
        });
        ledgerBalance -= refund;
      }
      if (ledgerBalance !== BigInt(0)) {
        throw new Error("Ledger pembatalan tidak seimbang");
      }
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: "CANCELLED",
        escrowStatus:
          settlement.refundAmount > 0
            ? settlement.administrationFee > 0
              ? "PARTIALLY_REFUNDED"
              : "REFUNDED"
            : order.escrowStatus,
      },
    });
    if (order.orderGroupId) {
      const children = await tx.order.findMany({
        where: { orderGroupId: order.orderGroupId },
        select: { status: true },
      });
      await tx.orderGroup.update({
        where: { id: order.orderGroupId },
        data: {
          status: aggregateOrderGroupStatus(
            children.map((child) => child.status)
          ),
        },
      });
    }
    await tx.auditLog.create({
      data: {
        entity: "ORDER",
        entityId: order.id,
        action: "ORDER_CANCELLED_BEFORE_MATERIAL",
        actorId: input.actorId,
        details: {
          refundAmount: settlement.refundAmount,
          administrationFee: settlement.administrationFee,
        } as Prisma.InputJsonObject,
      },
    });
    return { ...settlement, buyerOrgId: order.rfq.industryOrgId };
  });
}
