import { describe, it, expect } from "vitest";
import { checkReviewEligibility, submitReviewSchema } from "./rules";

describe("Review rules (BR-04)", () => {
  const base = {
    orderStatus: "COMPLETED",
    actorOrgId: "org-ind",
    industryOrgId: "org-ind",
    umkmOrgId: "org-umkm",
    alreadyReviewed: false,
  };

  it("mengizinkan industri mengulas UMKM setelah order COMPLETED", () => {
    const result = checkReviewEligibility(base);
    expect(result).toEqual({
      allowed: true,
      reviewerRole: "INDUSTRY",
      revieweeOrgId: "org-umkm",
    });
  });

  it("mengizinkan UMKM mengulas industri setelah order COMPLETED", () => {
    const result = checkReviewEligibility({ ...base, actorOrgId: "org-umkm" });
    expect(result).toEqual({
      allowed: true,
      reviewerRole: "UMKM",
      revieweeOrgId: "org-ind",
    });
  });

  it("menolak pihak luar yang tidak terlibat dalam order", () => {
    const result = checkReviewEligibility({
      ...base,
      actorOrgId: "org-outsider",
    });
    expect(result.allowed).toBe(false);
  });

  it("menolak ulasan sebelum order COMPLETED", () => {
    for (const status of [
      "CONFIRMED",
      "IN_PRODUCTION",
      "SHIPPED",
      "QC_FAILED",
      "CANCELLED",
    ]) {
      const result = checkReviewEligibility({ ...base, orderStatus: status });
      expect(result.allowed).toBe(false);
    }
  });

  it("menolak ulasan kedua dari pihak yang sama (sekali per order)", () => {
    const result = checkReviewEligibility({ ...base, alreadyReviewed: true });
    expect(result.allowed).toBe(false);
  });

  it("memvalidasi rentang rating 1 sampai 5", () => {
    expect(
      submitReviewSchema.safeParse({ orderId: "o1", rating: 0 }).success
    ).toBe(false);
    expect(
      submitReviewSchema.safeParse({ orderId: "o1", rating: 6 }).success
    ).toBe(false);
    expect(
      submitReviewSchema.safeParse({ orderId: "o1", rating: 4.5 }).success
    ).toBe(false);
    expect(
      submitReviewSchema.safeParse({
        orderId: "o1",
        rating: 5,
        comment: "Mantap",
      }).success
    ).toBe(true);
  });
});
