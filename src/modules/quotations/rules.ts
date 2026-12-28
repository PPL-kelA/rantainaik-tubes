/**
 * Aturan Penawaran UMKM (Spec 7.4, Q-01..Q-11, BR-12)
 * PBI-146, PBI-147, PBI-149
 */

export type ComplianceAnswer = "SESUAI" | "ALTERNATIF" | "TIDAK_SESUAI";

export interface QuotationItemPriceInput {
  unitPrice: number; // integer rupiah
  quantity: number;
}

export interface QuotationExtraCostInput {
  amount: number; // integer rupiah
  unit: "SEKALI" | "PER_PCS";
}

export interface QuotationComplianceInput {
  requirementId: string;
  isMandatory: boolean;
  answer: ComplianceAnswer;
  notes?: string;
}

export interface QuotationLotInput {
  rfqLotId: string;
  unitPrice: number;
  leadTimeDays: number;
  allocatedCapacity: number;
  materialSource: string;
  willingEqualPrice?: boolean;
  willingExtraLot?: boolean;
}

export interface QuotationValidationInput {
  umkmVerificationStatus: "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";
  allocationMode: "TUNGGAL" | "LOT";
  maxLotsPerUmkm: number;
  rfqQuotationDeadline: Date;
  rfqTargetLeadTimeDays: number;
  leadTimeDays: number;
  monthlyCapacity: number;
  existingActiveCommitment: number;
  allocatedCapacity: number;
  items: QuotationItemPriceInput[];
  extraCosts: QuotationExtraCostInput[];
  compliances: QuotationComplianceInput[];
  lots: QuotationLotInput[];
  totalItemQty?: number;
}

export function calculateQuotationTotal(
  items: QuotationItemPriceInput[],
  extraCosts: QuotationExtraCostInput[],
  totalQtyForPerPcs: number = 0
): number {
  const itemsSubtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const extraTotal = extraCosts.reduce((sum, cost) => {
    if (cost.unit === "PER_PCS") {
      return sum + cost.amount * totalQtyForPerPcs;
    }
    return sum + cost.amount;
  }, 0);
  return itemsSubtotal + extraTotal;
}

export function calculateComplianceSummary(
  compliances: QuotationComplianceInput[]
) {
  const totalCount = compliances.length;
  const sesuaiCount = compliances.filter((c) => c.answer === "SESUAI").length;
  const percent =
    totalCount > 0 ? Math.round((sesuaiCount / totalCount) * 100) : 100;
  const mandatoryViolations = compliances
    .filter((c) => c.isMandatory && c.answer === "TIDAK_SESUAI")
    .map((c) => c.requirementId);
  const missingAlternativeNotes = compliances
    .filter(
      (c) =>
        (c.answer === "ALTERNATIF" || c.answer === "TIDAK_SESUAI") &&
        (!c.notes || c.notes.trim().length === 0)
    )
    .map((c) => c.requirementId);

  return {
    sesuaiCount,
    totalCount,
    percent,
    mandatoryViolations,
    missingAlternativeNotes,
  };
}

export function validateQuotation(
  input: QuotationValidationInput,
  now: Date = new Date()
): { isValid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Q-01: Hanya UMKM VERIFIED
  if (input.umkmVerificationStatus !== "VERIFIED") {
    errors.push(
      "Hanya akun UMKM VERIFIED yang dapat mengirim penawaran (Q-01)"
    );
  }

  // Q-05 / BR-12: Penawaran terkunci setelah tenggat
  if (now.getTime() > input.rfqQuotationDeadline.getTime()) {
    errors.push("Tenggat penawaran sudah lewat, penawaran terkunci (Q-05)");
  }

  // Q-06: Semua item terisi
  if (input.items.length === 0) {
    errors.push("Minimal satu item penawaran wajib diisi (Q-06)");
  }
  for (const item of input.items) {
    if (item.unitPrice <= 0) {
      errors.push("Harga satuan item harus lebih dari Rp0 (Q-06)");
    }
  }

  // Matriks kesesuaian
  const compliance = calculateComplianceSummary(input.compliances);
  if (compliance.mandatoryViolations.length > 0) {
    errors.push("Syarat wajib RFQ tidak boleh dijawab Tidak sesuai (7.4.3)");
  }
  if (compliance.missingAlternativeNotes.length > 0) {
    errors.push(
      "Jawaban Alternatif atau Tidak sesuai wajib disertai catatan penjelasan (7.4.3)"
    );
  }

  // Mode LOT (PBI-149)
  if (input.allocationMode === "LOT") {
    if (input.lots.length === 0) {
      errors.push("Minimal satu lot harus dipilih pada RFQ mode LOT");
    }
    if (input.lots.length > input.maxLotsPerUmkm) {
      errors.push(
        `Jumlah lot yang ditawar (${input.lots.length}) melebihi batas maksimal ${input.maxLotsPerUmkm} lot per UMKM`
      );
    }
    for (const lot of input.lots) {
      if (!lot.materialSource || lot.materialSource.trim().length === 0) {
        errors.push("Sumber bahan wajib diisi untuk setiap lot yang ditawar");
      }
    }
  }

  // Q-06: Lead time melewati target adalah peringatan, bukan penolakan
  if (input.leadTimeDays > input.rfqTargetLeadTimeDays) {
    warnings.push(
      `Lead time (${input.leadTimeDays} hari) melewati target RFQ (${input.rfqTargetLeadTimeDays} hari) (Q-06)`
    );
  }

  // Q-08: Kapasitas terpakai > 100% adalah peringatan komitmen berlebih
  const totalCommitment =
    input.existingActiveCommitment + input.allocatedCapacity;
  if (input.monthlyCapacity > 0 && totalCommitment > input.monthlyCapacity) {
    const pct = Math.round((totalCommitment / input.monthlyCapacity) * 100);
    warnings.push(
      `Peringatan komitmen berlebih: total kapasitas terpakai mencapai ${pct}% dari kapasitas bulanan (Q-08)`
    );
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Q-04: Kerahasiaan antar-UMKM ditegakkan di server.
 */
export function canReadQuotation(params: {
  viewerRole: "INDUSTRY" | "UMKM" | "ADMIN";
  viewerOrgId: string;
  quotationOwnerOrgId: string;
  rfqOwnerOrgId: string;
}): boolean {
  if (params.viewerRole === "ADMIN") return true;
  if (params.viewerRole === "INDUSTRY") {
    return params.viewerOrgId === params.rfqOwnerOrgId;
  }
  if (params.viewerRole === "UMKM") {
    return params.viewerOrgId === params.quotationOwnerOrgId;
  }
  return false;
}

/**
 * Helper waktu untuk Server Component (menghindari Date.now() langsung saat render).
 */
export function getQuotationTimingInfo(
  quotationDeadline: Date,
  targetDeliveryDate?: Date
) {
  const nowMs = Date.now();
  const isDeadlinePassed = nowMs > quotationDeadline.getTime();
  const targetLeadTimeDays = targetDeliveryDate
    ? Math.max(
        1,
        Math.ceil(
          (targetDeliveryDate.getTime() - nowMs) / (24 * 60 * 60 * 1000)
        )
      )
    : 1;
  return { isDeadlinePassed, targetLeadTimeDays };
}
