import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadPlatformConfig: vi.fn(),
  listOverdueOrdersForInactivityCheck: vi.fn(),
  listInactiveOrdersAwaitingAdmin: vi.fn(),
  recordInactivityReminder: vi.fn(),
  send: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/modules/admin/service", () => ({
  loadPlatformConfig: mocks.loadPlatformConfig,
}));
vi.mock("@/modules/orders/inactivity-repo", () => ({
  listOverdueOrdersForInactivityCheck:
    mocks.listOverdueOrdersForInactivityCheck,
  listInactiveOrdersAwaitingAdmin: mocks.listInactiveOrdersAwaitingAdmin,
  recordInactivityReminder: mocks.recordInactivityReminder,
}));
vi.mock("@/lib/email", () => ({
  emailAdapter: { send: mocks.send },
}));
vi.mock("@/modules/audit/service", () => ({
  audit: mocks.audit,
}));

import { runUmkmInactivityCheckJob } from "./umkmInactivityJob";

describe("job UMKM tidak aktif", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadPlatformConfig.mockResolvedValue({
      params: { umkmInactivityDays: 5, umkmInactivityGraceHours: 72 },
    });
    mocks.listOverdueOrdersForInactivityCheck.mockResolvedValue([
      {
        id: "order-1",
        orderNumber: "PO-1",
        umkmOrg: {
          name: "Konveksi A",
          members: [{ user: { email: "umkm@example.test" } }],
        },
      },
    ]);
    mocks.listInactiveOrdersAwaitingAdmin.mockResolvedValue([
      { id: "order-2" },
    ]);
    mocks.send.mockResolvedValue({ success: true });
    mocks.recordInactivityReminder.mockResolvedValue(true);
  });

  it("mengirim pengingat, mencatat masa tenggang, lalu menandai order siap ditinjau admin", async () => {
    const now = new Date("2026-12-21T10:00:00.000Z");
    const result = await runUmkmInactivityCheckJob(now);

    expect(mocks.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: "umkm@example.test" })
    );
    expect(mocks.recordInactivityReminder).toHaveBeenCalledWith({
      orderId: "order-1",
      sentAt: now,
      graceUntil: new Date("2026-12-24T10:00:00.000Z"),
    });
    expect(result.awaitingAdminOrderIds).toEqual(["order-2"]);
  });

  it("mengembalikan error jika pengingat tidak berhasil dikirim", async () => {
    mocks.send.mockResolvedValue({ success: false });
    await expect(
      runUmkmInactivityCheckJob(new Date("2026-12-21T10:00:00.000Z"))
    ).rejects.toThrow("Pengiriman pengingat gagal");
    expect(mocks.recordInactivityReminder).not.toHaveBeenCalled();
  });
});
