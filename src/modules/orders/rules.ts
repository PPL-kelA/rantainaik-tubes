export type MilestoneState =
  | "PENDING"
  | "FUNDED"
  | "IN_PRODUCTION"
  | "QC"
  | "RELEASED"
  | "CANCELLED"
  | "DISPUTED";

export type MilestoneEvent =
  "FUNDED" | "START_PRODUCTION" | "QC_READY" | "RELEASE" | "CANCEL" | "DISPUTE";

export function validateSubOrderTotals(
  orderTotal: number,
  subTotals: number[]
) {
  if (!Number.isSafeInteger(orderTotal) || orderTotal < 0) {
    return { isValid: false, error: "Total order tidak valid" };
  }
  const subTotal = subTotals.reduce((sum, value) => sum + value, 0);
  if (!subTotals.length)
    return { isValid: false, error: "Tidak ada sub-order" };
  if (!subTotals.every((value) => Number.isSafeInteger(value) && value >= 0)) {
    return { isValid: false, error: "Total sub-order tidak valid" };
  }
  if (subTotal !== orderTotal) {
    return {
      isValid: false,
      error: `Total sub-order (${subTotal}) tidak sama dengan total order (${orderTotal})`,
    };
  }
  return { isValid: true, error: null };
}

export function transitionMilestone(
  from: MilestoneState,
  event: MilestoneEvent
): MilestoneState {
  const allowed: Record<
    MilestoneState,
    Partial<Record<MilestoneEvent, MilestoneState>>
  > = {
    PENDING: { FUNDED: "FUNDED", CANCEL: "CANCELLED", DISPUTE: "DISPUTED" },
    FUNDED: {
      START_PRODUCTION: "IN_PRODUCTION",
      CANCEL: "CANCELLED",
      DISPUTE: "DISPUTED",
    },
    IN_PRODUCTION: { QC_READY: "QC", CANCEL: "CANCELLED", DISPUTE: "DISPUTED" },
    QC: { RELEASE: "RELEASED", CANCEL: "CANCELLED", DISPUTE: "DISPUTED" },
    DISPUTED: { RELEASE: "RELEASED", CANCEL: "CANCELLED" },
    RELEASED: {},
    CANCELLED: {},
  };
  const next = allowed[from][event];
  if (!next) throw new Error(`Transisi milestone ilegal: ${from} -> ${event}`);
  return next;
}

export function milestoneEvidenceRequired(stage: string) {
  return (
    stage === "BAHAN_TIBA" || stage === "QC_INTERNAL" || stage === "SIAP_KIRIM"
  );
}

export type OrderGroupChildStatus =
  | "AWAITING_FUNDING"
  | "CONFIRMED"
  | "MATERIAL_READY"
  | "IN_PRODUCTION"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "RECEIVED"
  | "QC_PASSED"
  | "QC_PASSED_WITH_NOTES"
  | "QC_FAILED"
  | "REWORK"
  | "PARTIALLY_COMPLETED"
  | "PARTIALLY_FAILED"
  | "COMPLETED"
  | "CANCELLED"
  | "FAILED";

export type OrderGroupStatus =
  | OrderGroupChildStatus
  | "PARTIALLY_COMPLETED"
  | "PARTIALLY_FAILED";

export function aggregateOrderGroupStatus(
  statuses: OrderGroupChildStatus[]
): OrderGroupStatus {
  if (!statuses.length) throw new Error("Order induk tidak memiliki sub-order");

  const completed = statuses.filter((status) => status === "COMPLETED").length;
  const failed = statuses.filter(
    (status) => status === "FAILED" || status === "CANCELLED"
  ).length;

  if (completed === statuses.length) return "COMPLETED";
  if (failed === statuses.length) return "FAILED";
  if (failed > 0) return "PARTIALLY_FAILED";
  if (completed > 0) return "PARTIALLY_COMPLETED";
  return statuses[0];
}
