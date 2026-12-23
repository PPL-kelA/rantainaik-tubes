import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadPlatformConfig: vi.fn(),
  listAutoConfirmableQcOrders: vi.fn(),
  releaseAutoConfirmedQc: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/modules/admin/service", () => ({
  loadPlatformConfig: mocks.loadPlatformConfig,
}));
vi.mock("@/modules/orders/qc-repo", () => ({
  listAutoConfirmableQcOrders: mocks.listAutoConfirmableQcOrders,
  releaseAutoConfirmedQc: mocks.releaseAutoConfirmedQc,
}));
vi.mock("@/modules/audit/service", () => ({
  audit: mocks.audit,
}));

import { runQcAutoConfirmJob, subtractBusinessDays } from "./qcAutoConfirmJob";

describe("penghitungan tenggat konfirmasi QC otomatis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadPlatformConfig.mockResolvedValue({
      params: { autoConfirmQcDays: 5 },
    });
    mocks.listAutoConfirmableQcOrders.mockResolvedValue([{ id: "order-1" }]);
    mocks.releaseAutoConfirmedQc.mockResolvedValue({
      grossAmount: BigInt(100_000),
      commission: BigInt(5_000),
      payout: BigInt(95_000),
    });
  });

  it("menghitung hanya hari kerja dan mempertahankan waktu", () => {
    const monday = new Date("2026-12-21T10:00:00.000Z");
    expect(subtractBusinessDays(monday, 1).toISOString()).toBe(
      "2026-12-18T10:00:00.000Z"
    );
    expect(subtractBusinessDays(monday, 5).toISOString()).toBe(
      "2026-12-14T10:00:00.000Z"
    );
  });

  it("menolak jendela hari kerja yang invalid", () => {
    expect(() => subtractBusinessDays(new Date(), -1)).toThrow(
      "Jumlah hari kerja tidak valid"
    );
  });

  it("merilis order eligible melalui job sistem dan mencatat audit", async () => {
    const now = new Date("2026-12-21T10:00:00.000Z");
    const result = await runQcAutoConfirmJob(now);

    expect(mocks.listAutoConfirmableQcOrders).toHaveBeenCalledWith(
      new Date("2026-12-14T10:00:00.000Z")
    );
    expect(result.releasedOrderIds).toEqual(["order-1"]);
    expect(mocks.audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "QC_AUTO_CONFIRMED" })
    );
  });
});
