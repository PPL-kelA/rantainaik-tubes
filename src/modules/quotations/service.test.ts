import { beforeEach, describe, expect, it, vi } from "vitest";
import * as repo from "./repo";
import * as auditService from "@/modules/audit/service";
import {
  confirmQuotationAddendum,
  getQuotationForViewer,
  saveOrSubmitQuotation,
  withdrawQuotation,
} from "./service";

vi.mock("./repo", () => ({
  findQuotationById: vi.fn(),
  getRfqForQuotation: vi.fn(),
  getUmkmOrgForQuotation: vi.fn(),
  getUmkmActiveCapacityCommitment: vi.fn(),
  createQuotationRecord: vi.fn(),
  updateQuotationRecord: vi.fn(),
  updateQuotationStatus: vi.fn(),
}));

vi.mock("@/modules/audit/service", () => ({
  audit: vi.fn().mockResolvedValue(null),
}));

const mockedRepo = vi.mocked(repo);
const mockedAudit = vi.mocked(auditService.audit);

describe("T10 / Fase 1: Service Penawaran UMKM (Q-01..Q-11)", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  const deadlineFuture = new Date("2026-12-20T23:59:59Z");
  const deliveryFuture = new Date("2027-01-15T23:59:59Z");

  const baseRfq = {
    id: "rfq-1",
    rfqNumber: "RFQ-0007",
    industryOrgId: "ind-1",
    status: "OPEN",
    visibility: "TERBUKA",
    allocationMode: "TUNGGAL",
    maxLotsPerUmkm: 1,
    quotationDeadline: deadlineFuture,
    targetDeliveryDate: deliveryFuture,
    invitations: [],
    items: [
      {
        id: "item-1",
        totalQuantity: 200,
        name: "Kemeja",
        fabricType: "Oxford",
        color: "Navy",
      },
      {
        id: "item-2",
        totalQuantity: 100,
        name: "Rompi",
        fabricType: "Twill",
        color: "Navy",
      },
    ],
    lots: [],
    requirements: [
      { id: "r1", type: "LEGAL", description: "NIB", isMandatory: true },
      { id: "r2", type: "LEGAL", description: "NPWP", isMandatory: true },
      { id: "r3", type: "MUTU", description: "QC Internal", isMandatory: true },
      {
        id: "r4",
        type: "MUTU",
        description: "Toleransi 1cm",
        isMandatory: true,
      },
      {
        id: "r5",
        type: "JADWAL",
        description: "Kirim tepat",
        isMandatory: true,
      },
      { id: "r6", type: "PACKING", description: "Polybag", isMandatory: true },
      {
        id: "r7",
        type: "SAMPEL",
        description: "Sampel 1 pcs",
        isMandatory: true,
      },
      {
        id: "r8",
        type: "BAHAN",
        description: "Kain khusus",
        isMandatory: false,
      },
    ],
  };

  const baseUmkm = {
    id: "umkm-a",
    name: "CV Karya Mandiri",
    type: "UMKM",
    verificationStatus: "VERIFIED",
    capabilities: [{ monthlyCapacity: 300 }],
  };

  const validInput = {
    quotationId: null,
    rfqId: "rfq-1",
    intent: "SUBMIT" as const,
    validUntil: "2026-12-30",
    includePpn: false,
    leadTimeDays: 28,
    allocatedCapacity: 200,
    fulfillableDate: "2027-01-10",
    shippingBearer: "UMKM",
    rejectPolicy: "Ganti 100%",
    notes: "Siap produksi",
    items: [
      {
        rfqItemId: "item-1",
        unitPrice: 118_000,
        quantity: 200,
        offeredMaterial: "Oxford",
        materialStatus: "SESUAI" as const,
        offeredDecoration: "Bordir",
      },
      {
        rfqItemId: "item-2",
        unitPrice: 96_000,
        quantity: 100,
        offeredMaterial: "Drill 250",
        materialStatus: "ALTERNATIF" as const,
        offeredDecoration: null,
      },
    ],
    extraCosts: [
      { name: "Setup bordir", amount: 350_000, unit: "SEKALI" as const },
      { name: "Packing khusus", amount: 200_000, unit: "SEKALI" as const },
    ],
    compliances: [
      { requirementId: "r1", answer: "SESUAI" as const, notes: null },
      { requirementId: "r2", answer: "SESUAI" as const, notes: null },
      { requirementId: "r3", answer: "SESUAI" as const, notes: null },
      { requirementId: "r4", answer: "SESUAI" as const, notes: null },
      { requirementId: "r5", answer: "SESUAI" as const, notes: null },
      { requirementId: "r6", answer: "SESUAI" as const, notes: null },
      { requirementId: "r7", answer: "SESUAI" as const, notes: null },
      {
        requirementId: "r8",
        answer: "ALTERNATIF" as const,
        notes: "Pakai Drill 250 gsm",
      },
    ],
    lots: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockedRepo.getRfqForQuotation.mockResolvedValue(baseRfq as never);
    mockedRepo.getUmkmOrgForQuotation.mockResolvedValue(baseUmkm as never);
    mockedRepo.getUmkmActiveCapacityCommitment.mockResolvedValue(0);
    mockedRepo.createQuotationRecord.mockImplementation(
      async (data) =>
        ({
          id: "quo-1",
          ...data,
        }) as never
    );
    mockedRepo.updateQuotationRecord.mockImplementation(
      async (id, data) =>
        ({
          id,
          ...data,
        }) as never
    );
    mockedRepo.updateQuotationStatus.mockImplementation(
      async (id, status) =>
        ({
          id,
          status,
          rfqId: "rfq-1",
        }) as never
    );
  });

  it("Menghitung & menyimpan RFQ-0007 total Rp33.750.000 dengan kesesuaian 7/8 (88%)", async () => {
    const result = await saveOrSubmitQuotation(
      validInput,
      "umkm-a",
      "user-1",
      now
    );

    expect(result.totalAmount).toBe(33_750_000);
    expect(result.sesuaiCount).toBe(7);
    expect(result.totalRequirements).toBe(8);
    expect(result.compliancePercent).toBe(88);
    expect(result.status).toBe("SUBMITTED");
    expect(mockedRepo.createQuotationRecord).toHaveBeenCalledTimes(1);
    expect(mockedAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "QUOTATION_SUBMITTED" })
    );
  });

  it("Menolak penawaran setelah tenggat (BR-12 / Q-05)", async () => {
    const afterDeadline = new Date("2026-12-21T00:00:01Z");
    await expect(
      saveOrSubmitQuotation(validInput, "umkm-a", "user-1", afterDeadline)
    ).rejects.toThrow("Tenggat penawaran sudah lewat");
  });

  it("Kapasitas > 100% menjadi peringatan, bukan blokir (Q-08)", async () => {
    mockedRepo.getUmkmActiveCapacityCommitment.mockResolvedValue(200);
    const result = await saveOrSubmitQuotation(
      validInput, // 200 + 200 = 400 > 300 (133%)
      "umkm-a",
      "user-1",
      now
    );
    expect(result.status).toBe("SUBMITTED");
    expect(result.warnings.some((w) => w.includes("Q-08"))).toBe(true);
  });

  it("Menolak penawaran mode LOT yang melebihi maxLotsPerUmkm (PBI-149)", async () => {
    mockedRepo.getRfqForQuotation.mockResolvedValue({
      ...baseRfq,
      allocationMode: "LOT",
      maxLotsPerUmkm: 1,
      lots: [
        { id: "lot-a", name: "Lot A", qtyTotal: 50 },
        { id: "lot-b", name: "Lot B", qtyTotal: 50 },
      ],
    } as never);

    await expect(
      saveOrSubmitQuotation(
        {
          ...validInput,
          items: [],
          lots: [
            {
              rfqLotId: "lot-a",
              unitPrice: 112_000,
              leadTimeDays: 20,
              allocatedCapacity: 50,
              materialSource: "KTC-140",
              willingEqualPrice: false,
              willingExtraLot: false,
            },
            {
              rfqLotId: "lot-b",
              unitPrice: 112_000,
              leadTimeDays: 20,
              allocatedCapacity: 50,
              materialSource: "KTC-140",
              willingEqualPrice: false,
              willingExtraLot: false,
            },
          ],
        },
        "umkm-a",
        "user-1",
        now
      )
    ).rejects.toThrow("maksimal 1 lot per UMKM");
  });

  it("Otorisasi Q-04: UMKM B tidak boleh membaca atau menarik penawaran UMKM A", async () => {
    mockedRepo.findQuotationById.mockResolvedValue({
      id: "quo-a",
      rfqId: "rfq-1",
      umkmOrgId: "umkm-a",
      status: "SUBMITTED",
      rfq: { industryOrgId: "ind-1", rfqNumber: "RFQ-0007" },
    } as never);

    await expect(
      getQuotationForViewer({
        quotationId: "quo-a",
        viewerRole: "UMKM",
        viewerOrgId: "umkm-b",
      })
    ).rejects.toThrow("Q-04");

    await expect(
      withdrawQuotation("quo-a", "umkm-b", "user-b")
    ).rejects.toThrow("Q-04");
  });

  it("R-06: UMKM tidak diundang ditolak pada RFQ UNDANGAN", async () => {
    mockedRepo.getRfqForQuotation.mockResolvedValue({
      ...baseRfq,
      visibility: "UNDANGAN",
      invitations: [{ umkmOrgId: "umkm-other" }],
    } as never);

    await expect(
      saveOrSubmitQuotation(validInput, "umkm-a", "user-1", now)
    ).rejects.toThrow("R-06");
  });

  it("Revisi penawaran menaikkan version dan mengubah status menjadi RESUBMITTED", async () => {
    mockedRepo.findQuotationById.mockResolvedValue({
      id: "quo-1",
      rfqId: "rfq-1",
      umkmOrgId: "umkm-a",
      version: 1,
      status: "REVISION_REQUESTED",
      rfq: { industryOrgId: "ind-1", rfqNumber: "RFQ-0007" },
    } as never);

    const res = await saveOrSubmitQuotation(
      { ...validInput, quotationId: "quo-1" },
      "umkm-a",
      "user-1",
      now
    );

    expect(res.version).toBe(2);
    expect(res.status).toBe("RESUBMITTED");
    expect(mockedRepo.updateQuotationRecord).toHaveBeenCalledTimes(1);
  });

  it("Q-07: Konfirmasi addendum mengubah NEEDS_CONFIRMATION menjadi SUBMITTED", async () => {
    mockedRepo.findQuotationById.mockResolvedValue({
      id: "quo-1",
      rfqId: "rfq-1",
      umkmOrgId: "umkm-a",
      status: "NEEDS_CONFIRMATION",
      rfq: {
        industryOrgId: "ind-1",
        rfqNumber: "RFQ-0007",
        quotationDeadline: deadlineFuture,
      },
    } as never);

    const res = await confirmQuotationAddendum(
      "quo-1",
      "umkm-a",
      "user-1",
      now
    );
    expect(res.status).toBe("SUBMITTED");
    expect(mockedAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "QUOTATION_ADDENDUM_CONFIRMED" })
    );
  });
});
