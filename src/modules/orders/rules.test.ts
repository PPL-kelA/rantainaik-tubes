import { describe, expect, it } from "vitest";
import {
  aggregateOrderGroupStatus,
  milestoneEvidenceRequired,
  transitionMilestone,
  validateSubOrderTotals,
} from "./rules";

describe("PBI-164/166 aturan order dan milestone", () => {
  it("memvalidasi total sub-order sama dengan total induk", () => {
    expect(validateSubOrderTotals(100_000, [40_000, 60_000])).toEqual({
      isValid: true,
      error: null,
    });
    expect(validateSubOrderTotals(100_000, [40_000, 50_000]).isValid).toBe(
      false
    );
  });

  it("menjalankan transisi milestone valid", () => {
    expect(transitionMilestone("PENDING", "FUNDED")).toBe("FUNDED");
    expect(transitionMilestone("FUNDED", "START_PRODUCTION")).toBe(
      "IN_PRODUCTION"
    );
  });

  it("menolak transisi ilegal dan state terminal", () => {
    expect(() => transitionMilestone("PENDING", "RELEASE")).toThrow(
      "Transisi milestone ilegal"
    );
    expect(() => transitionMilestone("RELEASED", "CANCEL")).toThrow(
      "Transisi milestone ilegal"
    );
  });

  it("menandai milestone bukti foto", () => {
    expect(milestoneEvidenceRequired("BAHAN_TIBA")).toBe(true);
    expect(milestoneEvidenceRequired("START_CUTTING")).toBe(false);
  });

  it("mengagregasi status order induk tanpa mengubah status sub-order lain", () => {
    expect(
      aggregateOrderGroupStatus([
        "IN_PRODUCTION",
        "IN_PRODUCTION",
        "FAILED",
        "IN_PRODUCTION",
      ])
    ).toBe("PARTIALLY_FAILED");
    expect(
      aggregateOrderGroupStatus([
        "COMPLETED",
        "IN_PRODUCTION",
        "COMPLETED",
      ])
    ).toBe("PARTIALLY_COMPLETED");
    expect(() => aggregateOrderGroupStatus([])).toThrow(
      "Order induk tidak memiliki sub-order"
    );
  });
});
