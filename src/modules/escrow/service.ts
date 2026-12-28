import { audit } from "@/modules/audit/service";
import { loadPlatformConfig } from "@/modules/admin/service";
import { payoutAccountSchema } from "@/modules/orders/schema";
import { calculateCommission } from "./rules";
import * as repo from "./repo";

export async function fundEscrow(orderId: string, actorId?: string | null) {
  const order = await repo.getOrderEscrow(orderId);
  if (!order) throw new Error("Order tidak ditemukan");
  const config = await loadPlatformConfig();
  const deadlineAt = new Date(
    order.createdAt.getTime() +
      config.params.fundingDeadlineHours * 60 * 60 * 1000
  );
  const account = await repo.fundEscrowInDb({
    orderId,
    amount: order.totalAmount,
    deadlineAt,
    actorId,
  });
  await audit({
    entity: "ESCROW",
    entityId: orderId,
    action: "ESCROW_FUNDED",
    actorId,
    details: {
      amount: order.totalAmount.toString(),
      deadlineAt: deadlineAt.toISOString(),
    },
  });
  return account;
}

export async function savePayoutAccount(
  organizationId: string,
  rawInput: unknown
) {
  const input = payoutAccountSchema.parse(rawInput);
  const account = await repo.upsertPayoutAccount(organizationId, input);
  await audit({
    entity: "PAYOUT_ACCOUNT",
    entityId: account.id,
    action: "PAYOUT_ACCOUNT_UPDATED",
    actorId: organizationId,
  });
  return account;
}

export async function releaseStageOne(
  orderId: string,
  actorId?: string | null
) {
  const config = await loadPlatformConfig();
  const result = await repo.releaseStageOneInDb({
    orderId,
    commissionPercent: config.params.commissionPercent,
    actorId,
  });
  await audit({
    entity: "ESCROW",
    entityId: orderId,
    action: "ESCROW_STAGE1_RELEASED",
    actorId,
    details: {
      grossAmount: result.grossAmount.toString(),
      commission: result.commission.toString(),
      payout: result.payout.toString(),
      remainingBalance: result.remainingBalance.toString(),
    },
  });
  return result;
}

export function getCommissionAmount(amount: number, commissionPercent: number) {
  return calculateCommission(amount, commissionPercent);
}
