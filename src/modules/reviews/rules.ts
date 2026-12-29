import { z } from "zod";

export const submitReviewSchema = z.object({
  orderId: z.string().min(1, "ID order wajib diisi"),
  rating: z
    .number()
    .int("Rating harus bilangan bulat")
    .min(1, "Rating minimal 1 bintang")
    .max(5, "Rating maksimal 5 bintang"),
  comment: z
    .string()
    .trim()
    .max(1000, "Komentar maksimal 1.000 karakter")
    .optional(),
});

export interface ReviewEligibilityInput {
  orderStatus: string;
  actorOrgId: string;
  industryOrgId: string;
  umkmOrgId: string;
  alreadyReviewed: boolean;
}

export type ReviewEligibilityResult =
  | {
      allowed: true;
      reviewerRole: "INDUSTRY" | "UMKM";
      revieweeOrgId: string;
    }
  | {
      allowed: false;
      reason: string;
    };

/**
 * Validasi aturan bisnis BR-04:
 * - Hanya setelah order berstatus COMPLETED
 * - Hanya oleh pihak yang terlibat langsung (Industri pembeli atau UMKM pelaksana)
 * - Hanya satu kali per order/sub-order (tidak dapat diubah)
 */
export function checkReviewEligibility(
  input: ReviewEligibilityInput
): ReviewEligibilityResult {
  const isIndustry = input.actorOrgId === input.industryOrgId;
  const isUmkm = input.actorOrgId === input.umkmOrgId;

  if (!isIndustry && !isUmkm) {
    return {
      allowed: false,
      reason:
        "Hanya pihak yang terlibat dalam order ini yang dapat memberi ulasan.",
    };
  }

  if (input.orderStatus !== "COMPLETED") {
    return {
      allowed: false,
      reason: "Ulasan hanya dapat dikirim setelah order berstatus selesai.",
    };
  }

  if (input.alreadyReviewed) {
    return {
      allowed: false,
      reason:
        "Anda sudah mengirim ulasan untuk order ini dan ulasan tidak dapat diubah.",
    };
  }

  return {
    allowed: true,
    reviewerRole: isIndustry ? "INDUSTRY" : "UMKM",
    revieweeOrgId: isIndustry ? input.umkmOrgId : input.industryOrgId,
  };
}
