import { describe, expect, it } from "vitest";
import {
  calculateEvaluationScore,
  canTransitionSampleStatus,
  validateLotAward,
} from "./evaluation";

describe("PBI-154 dan PBI-156: evaluasi serta alokasi pemenang", () => {
  it("menghitung skor evaluasi secara deterministik", () => {
    const score = calculateEvaluationScore({
      unitPrice: 100_000,
      lowestUnitPrice: 100_000,
      compliancePercent: 88,
      leadTimeDays: 30,
      targetLeadTimeDays: 30,
      readinessScore: 80,
      rating: 4,
    });

    expect(score).toBe(93);
  });

  it("menolak alokasi yang melebihi kapasitas UMKM", () => {
    const result = validateLotAward({
      allocationMode: "LOT",
      lotQty: 50,
      umkmMonthlyCapacity: 100,
      umkmAllocatedCapacity: 120,
      existingLotWinnerCount: 0,
      maxLotsPerUmkm: 2,
      needSample: false,
    });

    expect(result.isValid).toBe(false);
    expect(result.errors).toContain("Alokasi melebihi kapasitas bulanan UMKM");
  });

  it("menolak pemenang lot ketika sampel diwajibkan tetapi belum disetujui", () => {
    const result = validateLotAward({
      allocationMode: "LOT",
      lotQty: 50,
      umkmMonthlyCapacity: 200,
      umkmAllocatedCapacity: 50,
      existingLotWinnerCount: 0,
      maxLotsPerUmkm: 2,
      needSample: true,
      sampleStatus: "SUBMITTED",
    });

    expect(result.isValid).toBe(false);
  });

  it("menjamin satu pemenang aktif di mode TUNGGAL", () => {
    const result = validateLotAward({
      allocationMode: "TUNGGAL",
      lotQty: 200,
      umkmMonthlyCapacity: 500,
      umkmAllocatedCapacity: 200,
      existingLotWinnerCount: 1,
      maxLotsPerUmkm: 1,
      needSample: false,
    });

    expect(result.isValid).toBe(false);
  });

  it("mengikuti transisi status sampel yang sah", () => {
    expect(canTransitionSampleStatus("REQUESTED", "SUBMITTED")).toBe(true);
    expect(canTransitionSampleStatus("REQUESTED", "APPROVED")).toBe(false);
    expect(canTransitionSampleStatus("SUBMITTED", "APPROVED")).toBe(true);
  });
});
