export type CancellationScenario =
  | "BUYER_BEFORE_MATERIAL"
  | "BUYER_AFTER_MATERIAL"
  | "BUYER_READY_TO_SHIP"
  | "MUTUAL_AGREEMENT"
  | "UMKM_WITHDRAWS";

export interface CancellationSettlementInput {
  scenario: CancellationScenario;
  orderAmount: number;
  escrowBalance: number;
  cancellationFeePercent: number;
  provenValue?: number;
  avoidableCosts?: number;
  agreedCompensation?: number;
}

export interface CancellationSettlement {
  refundAmount: number;
  compensationAmount: number;
  administrationFee: number;
}

function assertAmount(amount: number, label: string) {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error(`${label} tidak valid`);
  }
}

function clampCompensation(amount: number, escrowBalance: number) {
  assertAmount(amount, "Nilai kompensasi");
  if (amount > escrowBalance) {
    throw new Error("Kompensasi tidak boleh melebihi saldo escrow");
  }
  return amount;
}

export function calculateCancellationSettlement(
  input: CancellationSettlementInput
): CancellationSettlement {
  assertAmount(input.orderAmount, "Nilai order");
  assertAmount(input.escrowBalance, "Saldo escrow");
  if (input.escrowBalance > input.orderAmount) {
    throw new Error("Saldo escrow tidak boleh melebihi nilai order");
  }
  if (
    !Number.isSafeInteger(input.cancellationFeePercent) ||
    input.cancellationFeePercent < 0 ||
    input.cancellationFeePercent > 100
  ) {
    throw new Error("Persentase biaya administrasi tidak valid");
  }

  let compensationAmount = 0;
  let administrationFee = 0;

  switch (input.scenario) {
    case "BUYER_BEFORE_MATERIAL":
      administrationFee = Math.min(
        input.escrowBalance,
        Math.floor(
          (input.orderAmount * input.cancellationFeePercent) / 100
        )
      );
      break;
    case "BUYER_AFTER_MATERIAL":
      compensationAmount = clampCompensation(
        input.provenValue ?? 0,
        input.escrowBalance
      );
      break;
    case "BUYER_READY_TO_SHIP": {
      const provenValue = input.provenValue ?? 0;
      const avoidableCosts = input.avoidableCosts ?? 0;
      assertAmount(provenValue, "Nilai terbukti");
      assertAmount(avoidableCosts, "Biaya yang dapat dihemat");
      compensationAmount = clampCompensation(
        Math.max(0, provenValue - avoidableCosts),
        input.escrowBalance
      );
      break;
    }
    case "MUTUAL_AGREEMENT":
      compensationAmount = clampCompensation(
        input.agreedCompensation ?? 0,
        input.escrowBalance
      );
      break;
    case "UMKM_WITHDRAWS":
      break;
  }

  return {
    refundAmount: input.escrowBalance - compensationAmount - administrationFee,
    compensationAmount,
    administrationFee,
  };
}
