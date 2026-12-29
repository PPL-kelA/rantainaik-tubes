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
  preferredQuotationId?: string;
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
  return db.$transaction(
    async (tx) => {
      if (input.allocationMode === "TUNGGAL") {
        const existing = await tx.order.findFirst({
          where: { rfqId: input.rfqId },
        });
        if (existing) return existing;
      }

      const existingOrders =
        input.allocationMode === "LOT"
          ? await tx.order.findMany({
              where: { rfqId: input.rfqId },
              select: {
                id: true,
                rfqLotId: true,
                quotationId: true,
                orderGroupId: true,
              },
            })
          : [];

      const existingLotIds = new Set(
        existingOrders.map((o) => o.rfqLotId).filter(Boolean)
      );
      const pendingWinners =
        input.allocationMode === "LOT"
          ? input.winners.filter(
              (w) => !w.rfqLotId || !existingLotIds.has(w.rfqLotId)
            )
          : input.winners;

      if (pendingWinners.length === 0) {
        const matchedExisting =
          (input.preferredQuotationId
            ? existingOrders.find(
                (o) => o.quotationId === input.preferredQuotationId
              )
            : null) ?? existingOrders[0];
        if (matchedExisting) {
          const full = await tx.order.findUnique({
            where: { id: matchedExisting.id },
          });
          if (full) return full;
        }
      }

      let group =
        input.allocationMode === "LOT"
          ? await tx.orderGroup.findFirst({
              where: { rfqId: input.rfqId },
            })
          : null;
      if (input.allocationMode === "LOT" && !group) {
        group = await tx.orderGroup.create({
          data: {
            rfqId: input.rfqId,
            status: "AWAITING_FUNDING",
          },
        });
      }

      const created = [];
      for (const [index, winner] of pendingWinners.entries()) {
        const order = await tx.order.create({
          data: {
            orderNumber: `PO-${Date.now()}-${existingOrders.length + index + 1}`,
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

      return (
        (input.preferredQuotationId
          ? created.find((o) => o.quotationId === input.preferredQuotationId)
          : null) ?? created[0]
      );
    },
    { maxWait: 10000, timeout: 25000 }
  );
}

export async function listIndustryOrders(industryOrgId: string) {
  return db.order.findMany({
    where: { rfq: { industryOrgId } },
    include: {
      rfq: {
        select: {
          rfqNumber: true,
          title: true,
          releaseTerms: true,
          items: { select: { totalQuantity: true } },
          industryOrg: { select: { name: true } },
        },
      },
      rfqLot: { select: { id: true, name: true, qtyTotal: true } },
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
          releaseTerms: true,
          items: { select: { totalQuantity: true } },
          industryOrg: { select: { name: true } },
        },
      },
      rfqLot: { select: { id: true, name: true, qtyTotal: true } },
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
