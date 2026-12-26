import { describe, expect, it } from "vitest";
import { commissionOnGrossAmount, validateSplitAmounts } from "./dispute-rules";

describe("aturan resolusi sengketa", () => {
  it("menerima pembagian jika rilis dan refund tepat sama dengan dana beku", () => {
    expect(
      validateSplitAmounts(
        BigInt(23_625_000),
        BigInt(15_000_000),
        BigInt(8_625_000)
      )
    ).toEqual({ isValid: true, error: null });
  });

  it("menolak selisih atau nominal negatif", () => {
    expect(
      validateSplitAmounts(BigInt(100), BigInt(60), BigInt(39)).isValid
    ).toBe(false);
    expect(
      validateSplitAmounts(BigInt(100), BigInt(-1), BigInt(101)).isValid
    ).toBe(false);
  });

  it("menghitung komisi sebagai proporsi gross rilis", () => {
    expect(commissionOnGrossAmount(BigInt(15_000_000), 5)).toBe(
      BigInt(750_000)
    );
  });
});
