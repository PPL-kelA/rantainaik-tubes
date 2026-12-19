export type DisputeResolution =
  | "RELEASE_FULL"
  | "REFUND_FULL"
  | "SPLIT"
  | "REWORK_FIRST";

export function validateSplitAmounts(
  frozenAmount: bigint,
  releaseGrossAmount: bigint,
  refundAmount: bigint
) {
  if (
    frozenAmount < BigInt(0) ||
    releaseGrossAmount < BigInt(0) ||
    refundAmount < BigInt(0)
  ) {
    return { isValid: false, error: "Nominal pembagian tidak boleh negatif" };
  }
  if (releaseGrossAmount + refundAmount !== frozenAmount) {
    return {
      isValid: false,
      error: "Total pembagian harus sama dengan dana yang dibekukan",
    };
  }
  return { isValid: true, error: null };
}

export function commissionOnGrossAmount(
  grossAmount: bigint,
  commissionPercent: number
) {
  if (grossAmount < BigInt(0)) throw new Error("Nominal rilis tidak valid");
  if (
    !Number.isSafeInteger(commissionPercent) ||
    commissionPercent < 0 ||
    commissionPercent > 100
  ) {
    throw new Error("Persentase komisi tidak valid");
  }
  return (grossAmount * BigInt(commissionPercent)) / BigInt(100);
}
