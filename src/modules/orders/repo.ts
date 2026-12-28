import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";

export async function findRfqAwardWinners(rfqId: string) {
  return db.rfq.findUnique({
    where: { id: rfqId },
    include: {
      lots: true,
      quotations: {
        include: { lots: true, umkmOrg: { select: { id: true, name: true } } },
      },
    },
  });
}

export async function findOrderByRfq(rfqId: string) {
  return db.order.findFirst({
    where: { rfqId },
    include: { orderGroup: true, milestones: true, escrowAccount: true },
  });
}

export async function createOrders(input: {
  rfqId: string;
  allocationMode: "TUNGGAL" | "LOT";
  targetDeliveryAt: Date;
  groupStatus?: "AWAITING_FUNDING";
  winners: Array<{
    quotationId: string;
    umkmOrgId: string;
    rfqLotId: string | null;
    totalAmount: bigint;
    snapshot: Prisma.InputJsonValue;
  }>;
  milestones: Array<{
    stage: string;
    sequence: number;
    dueAt: Date;
  }>;
}) {
  return db.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: { rfqId: input.rfqId },
    });
    if (existing) return existing;

    const group =
      input.allocationMode === "LOT"
        ? await tx.orderGroup.create({
            data: {
              rfqId: input.rfqId,
              status: "AWAITING_FUNDING",
            },
          })
        : null;

    const created = [];
    for (const [index, winner] of input.winners.entries()) {
      const order = await tx.order.create({
        data: {
          orderNumber: `PO-${Date.now()}-${index + 1}`,
          rfqId: input.rfqId,
          quotationId: winner.quotationId,
          rfqLotId: winner.rfqLotId,
          orderGroupId: group?.id ?? null,
          umkmOrgId: winner.umkmOrgId,
          totalAmount: winner.totalAmount,
          snapshot: winner.snapshot,
          status: "AWAITING_FUNDING",
          escrowStatus: "AWAITING_FUNDING",
          targetDeliveryAt: input.targetDeliveryAt,
          milestones: {
            create: input.milestones.map((milestone) => ({
              stage: milestone.stage,
              sequence: milestone.sequence,
              status: "PENDING",
              dueAt: milestone.dueAt,
            })),
          },
          escrowAccount: {
            create: { balance: BigInt(0) },
          },
        },
      });
      created.push(order);
    }
    return created[0];
  });
}

export async function listIndustryOrders(industryOrgId: string) {
  return db.order.findMany({
    where: { rfq: { industryOrgId } },
    include: {
      rfq: {
        select: {
          rfqNumber: true,
          title: true,
          industryOrg: { select: { name: true } },
        },
      },
      rfqLot: { select: { id: true, name: true } },
      umkmOrg: {
        select: { id: true, name: true, city: true, verificationStatus: true },
      },
      milestones: { orderBy: { sequence: "asc" } },
      escrowAccount: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listUmkmOrders(umkmOrgId: string) {
  return db.order.findMany({
    where: { umkmOrgId },
    include: {
      rfq: {
        select: {
          rfqNumber: true,
          title: true,
          industryOrg: { select: { name: true } },
        },
      },
      rfqLot: { select: { id: true, name: true } },
      milestones: { orderBy: { sequence: "asc" } },
      escrowAccount: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getIndustryOrder(orderId: string, industryOrgId: string) {
  return db.order.findFirst({
    where: { id: orderId, rfq: { industryOrgId } },
    include: {
      rfq: {
        include: {
          items: { include: { sizes: true } },
          orderGroups: {
            include: {
              orders: {
                include: {
                  rfqLot: true,
                  umkmOrg: { select: { id: true, name: true } },
                  escrowAccount: { select: { balance: true } },
                  qcRecords: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                    select: { result: true },
                  },
                },
              },
            },
          },
        },
      },
      rfqLot: { include: { sizes: true } },
      umkmOrg: true,
      milestones: { orderBy: { sequence: "asc" } },
      escrowAccount: true,
      qcRecords: {
        orderBy: { createdAt: "desc" },
        include: { defects: true },
      },
      disputes: {
        where: { status: { not: "RESOLVED" } },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

export async function getUmkmOrder(orderId: string, umkmOrgId: string) {
  return db.order.findFirst({
    where: { id: orderId, umkmOrgId },
    include: {
      rfq: true,
      rfqLot: true,
      umkmOrg: true,
      milestones: { orderBy: { sequence: "asc" } },
      escrowAccount: true,
    },
  });
}

export async function transitionMilestoneInDb(
  milestoneId: string,
  status:
    "FUNDED" | "IN_PRODUCTION" | "QC" | "RELEASED" | "CANCELLED" | "DISPUTED",
  evidenceUrl?: string,
  evidenceNote?: string
) {
  return db.orderMilestone.update({
    where: { id: milestoneId },
    data: {
      status,
      evidenceUrl: evidenceUrl ?? null,
      evidenceNote: evidenceNote ?? null,
      completedAt:
        status === "RELEASED" || status === "CANCELLED" ? new Date() : null,
    },
  });
}
