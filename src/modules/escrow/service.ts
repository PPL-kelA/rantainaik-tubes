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

export async function releaseFunds(
  milestoneId: string,
  role: "ADMIN" | "SYSTEM",
  actorId?: string | null
) {
  if (role !== "ADMIN" && role !== "SYSTEM") {
    throw new Error("Hanya admin atau sistem yang dapat memicu rilis dana");
  }
  const milestone = await repo.releaseFundsInDb({ milestoneId, actorId });
  await audit({
    entity: "MILESTONE",
    entityId: milestoneId,
    action: "FUNDS_RELEASED",
    actorId,
    details: { milestoneId },
  });
  return milestone;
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

export function getCommissionAmount(amount: number, commissionPercent: number) {
  return calculateCommission(amount, commissionPercent);
}
