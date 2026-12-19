import { describe, expect, it } from "vitest";
import { calculatePartialAcceptance } from "./lot-qc-rules";

describe("penyelesaian QC parsial lot", () => {
  it("membagi saldo tahap 2 berdasarkan proporsi unit lolos dan reject", () => {
    expect(calculatePartialAcceptance(BigInt(70_000), 8, 2)).toEqual({
      releaseGrossAmount: BigInt(56_000),
      refundAmount: BigInt(14_000),
    });
  });

  it("mengembalikan seluruh saldo jika semua unit ditolak", () => {
    expect(calculatePartialAcceptance(BigInt(70_000), 0, 5)).toEqual({
      releaseGrossAmount: BigInt(0),
      refundAmount: BigInt(70_000),
    });
  });

  it("menolak data unit kosong atau invalid", () => {
    expect(() => calculatePartialAcceptance(BigInt(1), 0, 0)).toThrow(
      "Tidak ada unit yang diperiksa"
    );
    expect(() => calculatePartialAcceptance(BigInt(1), -1, 1)).toThrow(
      "Jumlah unit QC tidak valid"
    );
  });
});
