import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  calculateAndSaveReadinessMock,
  cancelFailedLotMock,
  acceptPartialLotMock,
  activateBackupLotMock,
} = vi.hoisted(() => ({
  calculateAndSaveReadinessMock: vi.fn().mockResolvedValue({}),
  cancelFailedLotMock: vi.fn(),
  acceptPartialLotMock: vi.fn(),
  activateBackupLotMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue({
    user: { id: "ind-1", role: "INDUSTRY", organizationId: "org-ind" },
  }),
}));
vi.mock("@/modules/readiness/service", () => ({
  calculateAndSaveReadiness: calculateAndSaveReadinessMock,
}));
vi.mock("@/modules/orders/lot-qc-service", () => ({
  cancelFailedLot: cancelFailedLotMock,
  acceptPartialLot: acceptPartialLotMock,
  activateBackupLot: activateBackupLotMock,
}));

import {
  acceptPartialLotAction,
  activateBackupLotAction,
  cancelFailedLotAction,
} from "@/modules/orders/lot-qc-actions";

describe("Pemicu perhitungan ulang Readiness pada lot-qc-actions (BR-05)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("memicu calculateAndSaveReadiness saat lot gagal dibatalkan", async () => {
    cancelFailedLotMock.mockResolvedValue({
      orderId: "ord-1",
      supplierOrgId: "org-umkm-1",
      refundAmount: BigInt(1000000),
    });

    const res = await cancelFailedLotAction("ord-1");
    expect(res.success).toBe(true);
    expect(calculateAndSaveReadinessMock).toHaveBeenCalledWith("org-umkm-1");
  });

  it("memicu calculateAndSaveReadiness saat lot diterima parsial", async () => {
    acceptPartialLotMock.mockResolvedValue({
      supplierOrgId: "org-umkm-2",
      payout: BigInt(500000),
      refundAmount: BigInt(200000),
    });

    const res = await acceptPartialLotAction("ord-2");
    expect(res.success).toBe(true);
    expect(calculateAndSaveReadinessMock).toHaveBeenCalledWith("org-umkm-2");
  });

  it("memicu calculateAndSaveReadiness untuk UMKM yang gagal saat cadangan diaktifkan", async () => {
    activateBackupLotMock.mockResolvedValue({
      failedOrderId: "ord-3",
      failedSupplierOrgId: "org-umkm-3",
      replacementOrderId: "ord-4",
    });

    const res = await activateBackupLotAction("ord-3", "backup-lot-1");
    expect(res.success).toBe(true);
    expect(calculateAndSaveReadinessMock).toHaveBeenCalledWith("org-umkm-3");
  });
});
