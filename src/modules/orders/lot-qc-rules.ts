export function calculatePartialAcceptance(
  heldAmount: bigint,
  acceptedQuantity: number,
  rejectedQuantity: number
) {
  if (heldAmount < BigInt(0)) throw new Error("Saldo escrow tidak valid");
  if (
    !Number.isSafeInteger(acceptedQuantity) ||
    acceptedQuantity < 0 ||
    !Number.isSafeInteger(rejectedQuantity) ||
    rejectedQuantity < 0
  ) {
    throw new Error("Jumlah unit QC tidak valid");
  }
  const inspected = acceptedQuantity + rejectedQuantity;
  if (!Number.isSafeInteger(inspected) || inspected === 0) {
    throw new Error("Tidak ada unit yang diperiksa");
  }
  const releaseGrossAmount =
    (heldAmount * BigInt(acceptedQuantity)) / BigInt(inspected);
  return {
    releaseGrossAmount,
    refundAmount: heldAmount - releaseGrossAmount,
  };
}
