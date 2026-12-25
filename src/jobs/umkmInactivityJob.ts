import { subtractBusinessDays } from "@/lib/business-days";
import { emailAdapter } from "@/lib/email";
import { audit } from "@/modules/audit/service";
import { loadPlatformConfig } from "@/modules/admin/service";
import {
  listOverdueOrdersForInactivityCheck,
  listInactiveOrdersAwaitingAdmin,
  recordInactivityReminder,
} from "@/modules/orders/inactivity-repo";

export async function runUmkmInactivityCheckJob(now = new Date()) {
  const config = await loadPlatformConfig();
  const promisedDateCutoff = subtractBusinessDays(
    now,
    config.params.umkmInactivityDays
  );
  const overdueOrders =
    await listOverdueOrdersForInactivityCheck(promisedDateCutoff);
  const remindedOrderIds: string[] = [];

  for (const order of overdueOrders) {
    const recipients = order.umkmOrg.members.map((member) => member.user.email);
    if (recipients.length === 0) {
      throw new Error(`Tidak ada penerima pengingat untuk order ${order.id}`);
    }
    const responses = await Promise.all(
      recipients.map((to) =>
        emailAdapter.send({
          to,
          subject: `[RantaiNaik] Pembaruan diperlukan untuk order ${order.orderNumber}`,
          text: `Halo ${order.umkmOrg.name},\n\nMohon perbarui milestone produksi untuk order ${order.orderNumber}. Masa tenggang dimulai setelah pengingat ini dan akan berakhir pada ${new Date(now.getTime() + config.params.umkmInactivityGraceHours * 60 * 60 * 1000).toLocaleString("id-ID")}.\n\nSalam,\nTim RantaiNaik`,
        })
      )
    );
    if (responses.some((response) => !response.success)) {
      throw new Error(`Pengiriman pengingat gagal untuk order ${order.id}`);
    }
    const sentAt = now;
    const graceUntil = new Date(
      sentAt.getTime() + config.params.umkmInactivityGraceHours * 60 * 60 * 1000
    );
    const recorded = await recordInactivityReminder({
      orderId: order.id,
      sentAt,
      graceUntil,
    });
    if (recorded) {
      await audit({
        entity: "ORDER",
        entityId: order.id,
        action: "UMKM_INACTIVITY_REMINDER_SENT",
        actorId: null,
        details: {
          sentAt: sentAt.toISOString(),
          graceUntil: graceUntil.toISOString(),
        },
      });
      remindedOrderIds.push(order.id);
    }
  }

  const awaitingAdmin = await listInactiveOrdersAwaitingAdmin(now);
  return {
    processedAt: now.toISOString(),
    remindedOrderIds,
    awaitingAdminOrderIds: awaitingAdmin.map((order) => order.id),
  };
}
