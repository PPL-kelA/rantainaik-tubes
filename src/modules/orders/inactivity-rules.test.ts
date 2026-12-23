import { describe, expect, it } from "vitest";
import {
  isInactivityGraceExpired,
  shouldSendInactivityReminder,
} from "./inactivity-rules";

describe("aturan UMKM tidak aktif", () => {
  const promisedDate = new Date("2026-12-01T00:00:00.000Z");
  const cutoff = new Date("2026-12-08T00:00:00.000Z");

  it("mengirim pengingat bila milestone tidak diperbarui setelah target kirim", () => {
    expect(
      shouldSendInactivityReminder({
        targetDeliveryAt: promisedDate,
        lastMilestoneUpdateAt: new Date("2026-12-01T00:00:00.000Z"),
        reminderSentAt: null,
        reminderCutoff: cutoff,
      })
    ).toBe(true);
    expect(
      shouldSendInactivityReminder({
        targetDeliveryAt: promisedDate,
        lastMilestoneUpdateAt: new Date("2026-12-02T00:00:00.000Z"),
        reminderSentAt: null,
        reminderCutoff: cutoff,
      })
    ).toBe(false);
  });

  it("menghormati status pengingat dan batas masa tenggang", () => {
    expect(
      shouldSendInactivityReminder({
        targetDeliveryAt: promisedDate,
        lastMilestoneUpdateAt: null,
        reminderSentAt: new Date("2026-12-07T00:00:00.000Z"),
        reminderCutoff: cutoff,
      })
    ).toBe(false);
    expect(
      isInactivityGraceExpired(
        new Date("2026-12-08T00:00:00.000Z"),
        cutoff
      )
    ).toBe(true);
  });
});
