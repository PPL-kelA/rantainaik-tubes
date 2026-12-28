"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { requireRole } from "@/modules/auth/rules";
import { audit } from "@/modules/audit/service";
import { calculateAndSaveReadiness } from "@/modules/readiness/service";
import { checkReviewEligibility, submitReviewSchema } from "./rules";
import { createReviewInDb, findOrderForReview } from "./repo";

export async function submitReviewAction(input: {
  orderId: string;
  rating: number;
  comment?: string;
}) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }

    requireRole(session.user.role, ["INDUSTRY", "UMKM"]);
    const actorOrgId = session.user.organizationId;
    if (!actorOrgId) {
      return {
        success: false as const,
        error: "Organisasi pengguna tidak ditemukan.",
      };
    }

    const parsed = submitReviewSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false as const,
        error: parsed.error.issues[0]?.message ?? "Data ulasan tidak valid.",
      };
    }

    const order = await findOrderForReview(parsed.data.orderId);
    if (!order) {
      return {
        success: false as const,
        error: "Order tidak ditemukan.",
      };
    }

    const alreadyReviewed = order.reviews.some(
      (r) => r.reviewerOrgId === actorOrgId
    );
    const eligibility = checkReviewEligibility({
      orderStatus: order.status,
      actorOrgId,
      industryOrgId: order.rfq.industryOrgId,
      umkmOrgId: order.umkmOrgId,
      alreadyReviewed,
    });

    if (!eligibility.allowed) {
      return {
        success: false as const,
        error: eligibility.reason,
      };
    }

    const created = await createReviewInDb({
      orderId: order.id,
      reviewerOrgId: actorOrgId,
      revieweeOrgId: eligibility.revieweeOrgId,
      reviewerRole: eligibility.reviewerRole,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    });

    await audit({
      entity: "REVIEW",
      entityId: created.id,
      action: "REVIEW_SUBMITTED",
      actorId: session.user.id,
      details: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        reviewerRole: eligibility.reviewerRole,
        rating: created.rating,
      },
    });

    // BR-05: Perbarui readiness UMKM bila ulasan baru masuk
    if (eligibility.revieweeOrgId === order.umkmOrgId) {
      try {
        await calculateAndSaveReadiness(order.umkmOrgId);
      } catch (err) {
        console.error("[reviews] gagal hitung ulang readiness:", err);
      }
    }

    revalidatePath(`/industri/order/${order.id}`);
    revalidatePath("/industri/order");
    revalidatePath("/umkm/order");
    revalidatePath("/umkm/rfq");
    revalidatePath("/umkm/readiness");

    return {
      success: true as const,
      review: {
        id: created.id,
        rating: created.rating,
        comment: created.comment,
        reviewerRole: created.reviewerRole,
        createdAt: created.createdAt.toISOString(),
      },
    };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal menyimpan ulasan."),
    };
  }
}
