import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { aggregateOrderGroupStatus } from "./rules";

export async function listOverdueOrdersForInactivityCheck(
  promisedDateCutoff: Date
) {
  const orders = await db.order.findMany({
    where: {
      status: {
        in: [
          "CONFIRMED",
          "MATERIAL_READY",
          "IN_PRODUCTION",
          "READY_TO_SHIP",
          "SHIPPED",
        ],
      },
      targetDeliveryAt: { lte: promisedDateCutoff },
      inactivityReminderSentAt: null,
    },
    include: {
      milestones: { select: { updatedAt: true } },
      umkmOrg: {
        select: {
          name: true,
          members: { include: { user: { select: { email: true } } } },
        },
      },
    },
  });

  return orders.filter((order) => {
    const lastMilestoneUpdateAt = order.milestones.reduce<Date | null>(
      (latest, milestone) =>
        latest === null || milestone.updatedAt > latest
          ? milestone.updatedAt
          : latest,
      null
    );
    return (
      lastMilestoneUpdateAt === null ||
      lastMilestoneUpdateAt <= order.targetDeliveryAt
    );
  });
}

export async function recordInactivityReminder(input: {
  orderId: string;
  sentAt: Date;
  graceUntil: Date;
}) {
  const result = await db.order.updateMany({
    where: {
      id: input.orderId,
      inactivityReminderSentAt: null,
      status: {
        in: [
          "CONFIRMED",
          "MATERIAL_READY",
          "IN_PRODUCTION",
          "READY_TO_SHIP",
          "SHIPPED",
        ],
      },
    },
    data: {
      inactivityReminderSentAt: input.sentAt,
      inactivityGraceUntil: input.graceUntil,
    },
  });
  return result.count === 1;
}

export async function listInactiveOrdersAwaitingAdmin(now: Date) {
  return db.order.findMany({
    where: {
      inactivityGraceUntil: { lte: now },
      status: {
        in: [
          "CONFIRMED",
          "MATERIAL_READY",
          "IN_PRODUCTION",
          "READY_TO_SHIP",
          "SHIPPED",
        ],
      },
    },
    include: {
      rfq: { select: { rfqNumber: true, industryOrgId: true } },
      umkmOrg: { select: { id: true, name: true } },
      escrowAccount: { select: { balance: true } },
    },
  });
}

export async function failInactiveOrderInDb(input: {
  orderId: string;
  adminUserId: string;
  now: Date;
}) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        id: input.orderId,
        inactivityGraceUntil: { lte: input.now },
        status: {
          in: [
            "CONFIRMED",
            "MATERIAL_READY",
            "IN_PRODUCTION",
            "READY_TO_SHIP",
            "SHIPPED",
          ],
        },
      },
      include: {
        escrowAccount: { include: { entries: true } },
      },
    });
    if (!order) throw new Error("Order belum melewati masa tenggang UMKM");

    const activeDispute = await tx.dispute.findFirst({
      where: { orderId: order.id, status: { not: "RESOLVED" } },
      select: { id: true },
    });
    if (activeDispute)
      throw new Error("Order dengan sengketa aktif tidak dapat ditutup");

    const balance = order.escrowAccount?.balance ?? BigInt(0);
    const hasPriorRelease =
      order.escrowAccount?.entries.some((entry) => entry.type === "RELEASE") ??
      false;
    if (balance > BigInt(0) && order.escrowAccount) {
      const updated = await tx.escrowAccount.updateMany({
        where: { id: order.escrowAccount.id, balance },
        data: { balance: BigInt(0) },
      });
      if (updated.count !== 1)
        throw new Error("Saldo escrow berubah saat refund");
      await tx.escrowLedgerEntry.create({
        data: {
          escrowAccountId: order.escrowAccount.id,
          type: "REFUND",
          amount: balance,
          balanceBefore: balance,
          balanceAfter: BigInt(0),
          referenceId: order.id,
          idempotencyKey: `inactive-refund:${order.id}`,
          createdBy: input.adminUserId,
        },
      });
    }

    const escrowStatus =
      balance === BigInt(0)
        ? order.escrowStatus
        : hasPriorRelease
          ? "PARTIALLY_REFUNDED"
          : "REFUNDED";
    const failed = await tx.order.updateMany({
      where: {
        id: order.id,
        status: order.status,
        inactivityGraceUntil: { lte: input.now },
      },
      data: { status: "FAILED", escrowStatus, onTimeDelivery: false },
    });
    if (failed.count !== 1)
      throw new Error("Order berubah saat admin menetapkan FAILED");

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
        action: "INACTIVE_UMKM_ORDER_FAILED",
        actorId: input.adminUserId,
        details: {
          refundedAmount: balance.toString(),
          escrowStatus,
        } as Prisma.InputJsonObject,
      },
    });
    return {
      orderId: order.id,
      supplierOrgId: order.umkmOrgId,
      refundedAmount: balance,
    };
  });
}
