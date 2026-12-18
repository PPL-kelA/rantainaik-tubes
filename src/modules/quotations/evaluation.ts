export interface EvaluationInput {
  unitPrice: number;
  lowestUnitPrice: number;
  compliancePercent: number;
  leadTimeDays: number;
  targetLeadTimeDays: number;
  readinessScore: number;
  rating: number;
}

export interface EvaluationWeights {
  price: number;
  compliance: number;
  schedule: number;
  reputation: number;
}

export const DEFAULT_EVALUATION_WEIGHTS: EvaluationWeights = {
  price: 35,
  compliance: 25,
  schedule: 20,
  reputation: 20,
};

export function calculateEvaluationScore(
  input: EvaluationInput,
  weights: EvaluationWeights = DEFAULT_EVALUATION_WEIGHTS
): number {
  const priceScore =
    input.unitPrice > 0
      ? (input.lowestUnitPrice / input.unitPrice) * weights.price
      : 0;
  const complianceScore = (input.compliancePercent / 100) * weights.compliance;

  const lateness = input.leadTimeDays - input.targetLeadTimeDays;
  const scheduleRatio = lateness <= 0 ? 1 : Math.max(0, 1 - lateness / 30);
  const scheduleScore = scheduleRatio * weights.schedule;

  const readinessPart = Math.max(0, Math.min(100, input.readinessScore)) / 100;
  const ratingPart = Math.max(0, Math.min(5, input.rating)) / 5;
  const reputationScore =
    ((readinessPart + ratingPart) / 2) * weights.reputation;

  return Math.round(
    priceScore + complianceScore + scheduleScore + reputationScore
  );
}

export function validateLotAward(input: {
  allocationMode: "TUNGGAL" | "LOT";
  lotQty: number;
  umkmMonthlyCapacity: number;
  umkmAllocatedCapacity: number;
  existingLotWinnerCount: number;
  maxLotsPerUmkm: number;
  needSample: boolean;
  sampleStatus?:
    "REQUESTED" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED";
}): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (input.lotQty <= 0) {
    errors.push("Jumlah lot harus lebih dari nol");
  }
  if (
    input.umkmMonthlyCapacity > 0 &&
    input.umkmAllocatedCapacity > input.umkmMonthlyCapacity
  ) {
    errors.push("Alokasi melebihi kapasitas bulanan UMKM");
  }
  if (input.existingLotWinnerCount >= input.maxLotsPerUmkm) {
    errors.push("UMKM sudah mencapai batas maksimal lot");
  }
  if (input.needSample && input.sampleStatus !== "APPROVED") {
    errors.push(
      "Sampel UMKM harus disetujui sebelum penawaran dapat dimenangkan"
    );
  }
  if (input.allocationMode === "TUNGGAL" && input.existingLotWinnerCount >= 1) {
    errors.push("Mode TUNGGAL hanya boleh memiliki satu pemenang");
  }

  return { isValid: errors.length === 0, errors };
}

export function canTransitionSampleStatus(
  from: "REQUESTED" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED",
  to: "REQUESTED" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED"
): boolean {
  const transitions: Record<typeof from, (typeof to)[]> = {
    REQUESTED: ["SUBMITTED", "CANCELLED"],
    SUBMITTED: ["APPROVED", "REJECTED", "CANCELLED"],
    APPROVED: ["CANCELLED"],
    REJECTED: ["CANCELLED"],
    CANCELLED: [],
  };
  return transitions[from].includes(to);
}
