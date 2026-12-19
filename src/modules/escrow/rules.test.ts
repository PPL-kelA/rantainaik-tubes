import { describe, expect, it } from "vitest";
import { calculateCommission, computeBalance, isLedgerBalanced } from "./rules";

describe("PBI-168/169/170 aturan escrow", () => {
  it("menghitung dan merekonsiliasi saldo", () => {
    const entries = [
      { type: "FUND_IN" as const, amount: 100_000 },
      { type: "HOLD" as const, amount: 100_000 },
      { type: "RELEASE" as const, amount: 30_000 },
      { type: "FEE" as const, amount: 1_500 },
    ];
    expect(computeBalance(entries)).toBe(68_500);
    expect(isLedgerBalanced(entries)).toBe(true);
  });

  it("menolak saldo negatif", () => {
    expect(isLedgerBalanced([{ type: "RELEASE", amount: 1 }])).toBe(false);
  });

  it("menghitung komisi config-driven", () => {
    expect(calculateCommission(100_000, 5)).toBe(5_000);
    expect(calculateCommission(100_000, 7)).toBe(7_000);
  });
});
