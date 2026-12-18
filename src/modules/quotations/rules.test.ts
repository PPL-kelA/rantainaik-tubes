import { describe, it, expect } from "vitest";
import {
  calculateQuotationTotal,
  calculateComplianceSummary,
  validateQuotation,
  canReadQuotation,
  type QuotationValidationInput,
} from "./rules";

describe("PBI-146, PBI-147, PBI-149: Aturan Penawaran (Q-01..Q-11)", () => {
  const now = new Date("2026-11-10T10:00:00Z");
  const deadline = new Date("2026-11-25T23:59:59Z");

  it("Menghitung total contoh CV Karya Mandiri Konveksi = Rp33.750.000", () => {
    const total = calculateQuotationTotal(
      [
        { unitPrice: 118_000, quantity: 200 },
        { unitPrice: 96_000, quantity: 100 },
      ],
      [
        { amount: 350_000, unit: "SEKALI" },
        { amount: 200_000, unit: "SEKALI" },
      ]
    );
    expect(total).toBe(33_750_000);
  });

  it("Menghitung kesesuaian 7 dari 8 (88%) dan menolak TIDAK_SESUAI pada syarat wajib", () => {
    const compliances = [
      { requirementId: "r1", isMandatory: true, answer: "SESUAI" as const },
      { requirementId: "r2", isMandatory: true, answer: "SESUAI" as const },
      { requirementId: "r3", isMandatory: true, answer: "SESUAI" as const },
      { requirementId: "r4", isMandatory: true, answer: "SESUAI" as const },
      { requirementId: "r5", isMandatory: true, answer: "SESUAI" as const },
      { requirementId: "r6", isMandatory: true, answer: "SESUAI" as const },
      { requirementId: "r7", isMandatory: true, answer: "SESUAI" as const },
      {
        requirementId: "r8",
        isMandatory: false,
        answer: "ALTERNATIF" as const,
        notes: "Drill 250 gsm",
      },
    ];
    const summary = calculateComplianceSummary(compliances);
    expect(summary.sesuaiCount).toBe(7);
    expect(summary.totalCount).toBe(8);
    expect(summary.percent).toBe(88);
    expect(summary.mandatoryViolations).toHaveLength(0);

    const invalid = calculateComplianceSummary([
      { requirementId: "r1", isMandatory: true, answer: "TIDAK_SESUAI" },
    ]);
    expect(invalid.mandatoryViolations).toHaveLength(1);
  });

  const baseInput: QuotationValidationInput = {
    umkmVerificationStatus: "VERIFIED",
    allocationMode: "TUNGGAL",
    maxLotsPerUmkm: 1,
    rfqQuotationDeadline: deadline,
    rfqTargetLeadTimeDays: 30,
    leadTimeDays: 21,
    monthlyCapacity: 500,
    existingActiveCommitment: 200,
    allocatedCapacity: 150,
    items: [{ unitPrice: 118_000, quantity: 200 }],
    extraCosts: [],
    compliances: [{ requirementId: "r1", isMandatory: true, answer: "SESUAI" }],
    lots: [],
  };

  it("Menolak penawaran setelah tenggat (BR-12 / Q-05)", () => {
    const afterDeadline = new Date("2026-11-26T00:00:01Z");
    const res = validateQuotation(baseInput, afterDeadline);
    expect(res.isValid).toBe(false);
    expect(res.errors).toContain(
      "Tenggat penawaran sudah lewat, penawaran terkunci (Q-05)"
    );
  });

  it("Lead time melewati target dan kapasitas > 100% adalah peringatan, bukan penolakan (Q-06, Q-08)", () => {
    const res = validateQuotation(
      {
        ...baseInput,
        leadTimeDays: 40,
        allocatedCapacity: 400, // 200 + 400 = 600 > 500 (120%)
      },
      now
    );
    expect(res.isValid).toBe(true);
    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("Menolak penawaran mode LOT yang melebihi maks_lot_per_umkm (PBI-149)", () => {
    const res = validateQuotation(
      {
        ...baseInput,
        allocationMode: "LOT",
        maxLotsPerUmkm: 1,
        lots: [
          {
            rfqLotId: "lot-a",
            unitPrice: 112_000,
            leadTimeDays: 14,
            allocatedCapacity: 60,
            materialSource: "KTC-140",
          },
          {
            rfqLotId: "lot-b",
            unitPrice: 112_000,
            leadTimeDays: 14,
            allocatedCapacity: 60,
            materialSource: "KTC-140",
          },
        ],
      },
      now
    );
    expect(res.isValid).toBe(false);
    expect(res.errors.some((e) => e.includes("maksimal"))).toBe(true);
  });

  it("Kerahasiaan antar-UMKM (Q-04): UMKM B tidak bisa membaca penawaran UMKM A", () => {
    expect(
      canReadQuotation({
        viewerRole: "UMKM",
        viewerOrgId: "umkm-b",
        quotationOwnerOrgId: "umkm-a",
        rfqOwnerOrgId: "industri-1",
      })
    ).toBe(false);

    expect(
      canReadQuotation({
        viewerRole: "UMKM",
        viewerOrgId: "umkm-a",
        quotationOwnerOrgId: "umkm-a",
        rfqOwnerOrgId: "industri-1",
      })
    ).toBe(true);

    expect(
      canReadQuotation({
        viewerRole: "INDUSTRY",
        viewerOrgId: "industri-1",
        quotationOwnerOrgId: "umkm-a",
        rfqOwnerOrgId: "industri-1",
      })
    ).toBe(true);
  });
});
