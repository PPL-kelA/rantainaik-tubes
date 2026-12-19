export type LedgerEntryForBalance = {
  type:
    | "FUND_IN"
    | "HOLD"
    | "RELEASE"
    | "REFUND"
    | "FEE"
    | "COMPENSATION"
    | "REVERSAL";
  amount: number;
};

export function computeBalance(entries: LedgerEntryForBalance[]) {
  return entries.reduce((balance, entry) => {
    if (entry.type === "FUND_IN" || entry.type === "COMPENSATION")
      return balance + entry.amount;
    if (
      entry.type === "RELEASE" ||
      entry.type === "REFUND" ||
      entry.type === "FEE"
    ) {
      return balance - entry.amount;
    }
    if (entry.type === "REVERSAL") return balance - entry.amount;
    return balance;
  }, 0);
}

export function isLedgerBalanced(
  entries: LedgerEntryForBalance[],
  openingBalance = 0
) {
  const balance = openingBalance + computeBalance(entries);
  return Number.isSafeInteger(balance) && balance >= 0;
}

export function calculateCommission(amount: number, commissionPercent: number) {
  if (!Number.isSafeInteger(amount) || amount < 0)
    throw new Error("Nilai order tidak valid");
  if (
    !Number.isSafeInteger(commissionPercent) ||
    commissionPercent < 0 ||
    commissionPercent > 100
  ) {
    throw new Error("Persentase komisi tidak valid");
  }
  return Math.floor((amount * commissionPercent) / 100);
}
