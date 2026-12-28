import { db } from "@/lib/db";
import type { Role } from "@prisma/client";

export async function findOrderForReview(orderId: string) {
  return db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      umkmOrgId: true,
      rfq: {
        select: {
          industryOrgId: true,
        },
      },
      reviews: {
        select: {
          id: true,
          reviewerOrgId: true,
          revieweeOrgId: true,
          reviewerRole: true,
          rating: true,
          comment: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function createReviewInDb(data: {
  orderId: string;
  reviewerOrgId: string;
  revieweeOrgId: string;
  reviewerRole: Role;
  rating: number;
  comment?: string;
}) {
  return db.review.create({
    data: {
      orderId: data.orderId,
      reviewerOrgId: data.reviewerOrgId,
      revieweeOrgId: data.revieweeOrgId,
      reviewerRole: data.reviewerRole,
      rating: data.rating,
      comment: data.comment?.trim() || null,
    },
  });
}

export async function listReviewsByOrderIds(orderIds: string[]) {
  if (orderIds.length === 0) return [];
  return db.review.findMany({
    where: { orderId: { in: orderIds } },
    include: {
      reviewerOrg: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getOrgReviewSummary(organizationId: string) {
  const agg = await db.review.aggregate({
    where: { revieweeOrgId: organizationId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  return {
    averageRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(1)) : null,
    reviewCount: agg._count.rating,
  };
}
