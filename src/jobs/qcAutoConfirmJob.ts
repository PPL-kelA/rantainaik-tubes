import { audit } from "@/modules/audit/service";
import { loadPlatformConfig } from "@/modules/admin/service";
import { subtractBusinessDays } from "@/lib/business-days";
import {
  listAutoConfirmableQcOrders,
  releaseAutoConfirmedQc,
} from "@/modules/orders/qc-repo";

export { subtractBusinessDays };

export async function runQcAutoConfirmJob(now = new Date()) {
  const config = await loadPlatformConfig();
  const receivedBefore = subtractBusinessDays(
    now,
    config.params.autoConfirmQcDays
  );
  const orders = await listAutoConfirmableQcOrders(receivedBefore);
  const released = [];

  for (const order of orders) {
    const result = await releaseAutoConfirmedQc(order.id);
    await audit({
      entity: "ORDER",
      entityId: order.id,
      action: "QC_AUTO_CONFIRMED",
      actorId: null,
      details: {
        grossAmount: result.grossAmount.toString(),
        commission: result.commission.toString(),
        payout: result.payout.toString(),
      },
    });
    released.push(order.id);
  }

  return { processedAt: now.toISOString(), releasedOrderIds: released };
}
