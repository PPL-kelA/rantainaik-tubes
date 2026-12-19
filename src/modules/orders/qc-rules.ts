export const QC_DEFECT_TYPES = [
  "SEWING",
  "SIZE",
  "FABRIC_STAIN",
  "DECORATION",
  "LABEL_PACKING",
  "LOT_VARIATION",
] as const;

export type QcDefectType = (typeof QC_DEFECT_TYPES)[number];
export type QcResult = "PASSED" | "PASSED_WITH_NOTES" | "FAILED";

export interface QcDefectInput {
  size: string;
  type: QcDefectType;
  quantity: number;
}

export interface QcInput {
  result: QcResult;
  acceptedBySize: Record<string, number>;
  rejectedBySize: Record<string, number>;
  defects: QcDefectInput[];
  evidenceUrls: string[];
  note?: string;
}

export function validateQcInput(input: QcInput) {
  if (!input.acceptedBySize || !input.rejectedBySize) {
    return { isValid: false, error: "Rincian jumlah QC wajib diisi" };
  }

  const sizeCounts = [
    ...Object.values(input.acceptedBySize),
    ...Object.values(input.rejectedBySize),
  ];
  if (
    sizeCounts.some(
      (quantity) => !Number.isSafeInteger(quantity) || quantity < 0
    )
  ) {
    return { isValid: false, error: "Jumlah QC per ukuran tidak valid" };
  }
  const acceptedSizes = Object.keys(input.acceptedBySize).sort();
  const rejectedSizes = Object.keys(input.rejectedBySize).sort();
  if (
    acceptedSizes.length === 0 ||
    acceptedSizes.length !== rejectedSizes.length ||
    acceptedSizes.some((size, index) => size !== rejectedSizes[index])
  ) {
    return {
      isValid: false,
      error: "Rincian diterima dan reject harus memiliki ukuran yang sama",
    };
  }

  if (
    input.defects.some(
      (defect) =>
        !defect.size.trim() ||
        !acceptedSizes.includes(defect.size) ||
        !QC_DEFECT_TYPES.includes(defect.type) ||
        !Number.isSafeInteger(defect.quantity) ||
        defect.quantity <= 0
    )
  ) {
    return { isValid: false, error: "Rincian cacat QC tidak valid" };
  }

  if (input.evidenceUrls.some((url) => !url.trim())) {
    return { isValid: false, error: "Bukti foto QC tidak valid" };
  }

  return { isValid: true, error: null };
}

export function calculateRejectRate(
  acceptedBySize: Record<string, number>,
  rejectedBySize: Record<string, number>
) {
  const quantities = [
    ...Object.values(acceptedBySize),
    ...Object.values(rejectedBySize),
  ];
  if (
    quantities.some(
      (quantity) => !Number.isSafeInteger(quantity) || quantity < 0
    )
  ) {
    throw new Error("Jumlah QC per ukuran tidak valid");
  }

  const accepted = Object.values(acceptedBySize).reduce(
    (total, quantity) => total + quantity,
    0
  );
  const rejected = Object.values(rejectedBySize).reduce(
    (total, quantity) => total + quantity,
    0
  );
  const inspected = accepted + rejected;
  return inspected === 0 ? 0 : rejected / inspected;
}
