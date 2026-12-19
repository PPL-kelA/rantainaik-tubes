import { db } from "@/lib/db";
import { audit } from "@/modules/audit/service";

export async function refreshBuyerReputation(organizationId: string) {
  const orders = await db.order.findMany({
    where: { rfq: { industryOrgId: organizationId } },
    select: {
      id: true,
      escrowAccount: { select: { funding: { select: { status: true } } } },
      disputes: { select: { id: true } },
    },
  });
  const orderIds = orders.map((order) => order.id);
  const cancellations =
    orderIds.length === 0
      ? 0
      : await db.auditLog.count({
          where: {
            entity: "ORDER",
            entityId: { in: orderIds },
            action: "ORDER_CANCELLED_BEFORE_MATERIAL",
          },
        });
  const reputation = {
    cancellationCount: cancellations,
    expiredFundingCount: orders.filter((order) =>
      order.escrowAccount?.funding.some(
        (funding) => funding.status === "EXPIRED"
      )
    ).length,
    disputeCount: orders.reduce(
      (count, order) => count + order.disputes.length,
      0
    ),
  };

  await audit({
    entity: "BUYER_REPUTATION",
    entityId: organizationId,
    action: "REPUTATION_METRICS_REFRESHED",
    actorId: null,
    details: reputation,
  });

  return reputation;
}
