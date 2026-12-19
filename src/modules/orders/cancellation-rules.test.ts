import { describe, expect, it } from "vitest";
import { calculateCancellationSettlement } from "./cancellation-rules";

describe("perhitungan kompensasi pembatalan", () => {
  it("mengurangi biaya administrasi 2% sebelum bahan tiba", () => {
    expect(
      calculateCancellationSettlement({
        scenario: "BUYER_BEFORE_MATERIAL",
        orderAmount: 33_750_000,
        escrowBalance: 33_750_000,
        cancellationFeePercent: 2,
      })
    ).toEqual({
      refundAmount: 33_075_000,
      compensationAmount: 0,
      administrationFee: 675_000,
    });
  });

  it("membayar kompensasi sesuai bukti setelah bahan tiba", () => {
    expect(
      calculateCancellationSettlement({
        scenario: "BUYER_AFTER_MATERIAL",
        orderAmount: 50_000_000,
        escrowBalance: 35_000_000,
        cancellationFeePercent: 2,
        provenValue: 12_000_000,
      })
    ).toEqual({
      refundAmount: 23_000_000,
      compensationAmount: 12_000_000,
      administrationFee: 0,
    });
  });

  it("mengurangi biaya yang dapat dihemat setelah siap kirim", () => {
    expect(
      calculateCancellationSettlement({
        scenario: "BUYER_READY_TO_SHIP",
        orderAmount: 50_000_000,
        escrowBalance: 35_000_000,
        cancellationFeePercent: 2,
        provenValue: 45_000_000,
        avoidableCosts: 15_000_000,
      })
    ).toEqual({
      refundAmount: 5_000_000,
      compensationAmount: 30_000_000,
      administrationFee: 0,
    });
  });

  it("menghormati kesepakatan bersama dan mengembalikan penuh saat UMKM mundur", () => {
    expect(
      calculateCancellationSettlement({
        scenario: "MUTUAL_AGREEMENT",
        orderAmount: 50_000_000,
        escrowBalance: 35_000_000,
        cancellationFeePercent: 2,
        agreedCompensation: 20_000_000,
      })
    ).toEqual({
      refundAmount: 15_000_000,
      compensationAmount: 20_000_000,
      administrationFee: 0,
    });
    expect(
      calculateCancellationSettlement({
        scenario: "UMKM_WITHDRAWS",
        orderAmount: 50_000_000,
        escrowBalance: 35_000_000,
        cancellationFeePercent: 2,
      })
    ).toEqual({
      refundAmount: 35_000_000,
      compensationAmount: 0,
      administrationFee: 0,
    });
  });

  it("menolak input invalid dan pembagian yang melebihi saldo escrow", () => {
    expect(() =>
      calculateCancellationSettlement({
        scenario: "MUTUAL_AGREEMENT",
        orderAmount: 50_000_000,
        escrowBalance: 35_000_000,
        cancellationFeePercent: 2,
        agreedCompensation: 36_000_000,
      })
    ).toThrow("Kompensasi tidak boleh melebihi saldo escrow");
  });
});
