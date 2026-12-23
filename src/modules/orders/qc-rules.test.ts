import { describe, expect, it } from "vitest";
import { calculateRejectRate, validateQcInput, type QcInput } from "./qc-rules";

const validInput: QcInput = {
  result: "FAILED",
  acceptedBySize: { S: 8, M: 10 },
  rejectedBySize: { S: 2, M: 0 },
  defects: [{ size: "S", type: "SEWING", quantity: 2 }],
  evidenceUrls: ["/api/documents/files/qc-proof.jpg"],
};

describe("aturan data QC", () => {
  it("menerima hasil QC per ukuran dengan kategori cacat dan bukti", () => {
    expect(validateQcInput(validInput)).toEqual({ isValid: true, error: null });
  });

  it("menolak jumlah negatif, kategori cacat tidak dikenal, dan cacat tanpa jumlah", () => {
    expect(
      validateQcInput({
        ...validInput,
        acceptedBySize: { S: -1 },
      }).isValid
    ).toBe(false);
    expect(
      validateQcInput({
        ...validInput,
        defects: [{ size: "S", type: "SEWING", quantity: 0 }],
      }).isValid
    ).toBe(false);
    expect(
      validateQcInput({
        ...validInput,
        rejectedBySize: { XL: 0 },
      }).error
    ).toBe("Rincian diterima dan reject harus memiliki ukuran yang sama");
  });

  it("menghitung reject rate dari jumlah unit, bukan jumlah catatan cacat", () => {
    expect(calculateRejectRate({ S: 8, M: 10 }, { S: 2, M: 0 })).toBe(0.1);
    expect(calculateRejectRate({}, {})).toBe(0);
    expect(() => calculateRejectRate({ S: 2 }, { S: -1 })).toThrow(
      "Jumlah QC per ukuran tidak valid"
    );
  });
});
