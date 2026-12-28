import { db } from "@/lib/db";
import { audit } from "@/modules/audit/service";

export async function getBuyerReputationMetrics(organizationId: string) {
  const [orders, reviewAgg] = await Promise.all([
    db.order.findMany({
      where: { rfq: { industryOrgId: organizationId } },
      select: {
        id: true,
        status: true,
        escrowAccount: { select: { funding: { select: { status: true } } } },
        disputes: { select: { id: true } },
      },
    }),
    db.review.aggregate({
      where: { revieweeOrgId: organizationId },
      _avg: { rating: true },
      _count: { rating: true },
    }),
  ]);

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

  const fundedCount = orders.filter((order) =>
    order.escrowAccount?.funding.some((f) => f.status === "FUNDED")
  ).length;
  const expiredFundingCount = orders.filter((order) =>
    order.escrowAccount?.funding.some((funding) => funding.status === "EXPIRED")
  ).length;
  const fundingTotal = fundedCount + expiredFundingCount;

  return {
    totalOrders: orders.length,
    completedOrders: orders.filter((o) => o.status === "COMPLETED").length,
    cancellationCount: cancellations,
    expiredFundingCount,
    onTimeFundingPercent:
      fundingTotal > 0 ? Math.round((fundedCount / fundingTotal) * 100) : null,
    disputeCount: orders.reduce(
      (count, order) => count + order.disputes.length,
      0
    ),
    averageRating: reviewAgg._avg.rating
      ? Number(reviewAgg._avg.rating.toFixed(1))
      : null,
    reviewCount: reviewAgg._count.rating,
  };
}

export async function refreshBuyerReputation(organizationId: string) {
  const metrics = await getBuyerReputationMetrics(organizationId);
  const reputation = {
    cancellationCount: metrics.cancellationCount,
    expiredFundingCount: metrics.expiredFundingCount,
    disputeCount: metrics.disputeCount,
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
