import { loadPlatformConfig } from "@/modules/admin/service";
import {
  addDisputeEvidenceInDb,
  decideDisputeInDb,
  listAdminDisputes as listAdminDisputesInDb,
  listOrganizationDisputes as listOrganizationDisputesInDb,
  openDisputeInDb,
} from "./dispute-repo";

export async function openDispute(input: {
  orderId: string;
  organizationId: string;
  reason: string;
  demand: string;
  description?: string;
  demandAmount?: bigint;
}) {
  const allowedReasons = [
    "SPECIFICATION",
    "DEFECT",
    "LATE",
    "UMKM_INACTIVE",
    "CANCELLATION",
    "PAYMENT",
    "OTHER",
  ];
  const allowedDemands = [
    "REFUND_FULL",
    "REFUND_PARTIAL",
    "RELEASE",
    "COMPENSATION",
  ];
  if (
    !allowedReasons.includes(input.reason) ||
    !allowedDemands.includes(input.demand)
  ) {
    throw new Error("Alasan atau tuntutan sengketa tidak valid");
  }
  if (!input.reason.trim() || !input.demand.trim()) {
    throw new Error("Alasan dan tuntutan sengketa wajib diisi");
  }
  const config = await loadPlatformConfig();
  return openDisputeInDb({
    ...input,
    reason: input.reason.trim(),
    demand: input.demand.trim(),
    description: input.description?.trim(),
    claimWindowDays: config.params.disputeClaimWindowDays,
    now: new Date(),
  });
}

export async function addDisputeEvidence(input: {
  disputeId: string;
  organizationId: string;
  fileUrl?: string;
  text?: string;
}) {
  return addDisputeEvidenceInDb(input);
}

export async function decideDispute(input: {
  disputeId: string;
  actorId: string;
  actorRole: string;
  decision: "RELEASE_FULL" | "REFUND_FULL" | "SPLIT" | "REWORK_FIRST";
  decisionReason: string;
  splitReleaseGross?: bigint;
  splitRefundAmount?: bigint;
  reworkDueAt?: Date;
}) {
  const config = await loadPlatformConfig();
  return decideDisputeInDb({
    ...input,
    commissionPercent: config.params.commissionPercent,
  });
}

export async function listAdminDisputes() {
  return listAdminDisputesInDb();
}

export async function listOrganizationDisputes(organizationId: string) {
  return listOrganizationDisputesInDb(organizationId);
}
