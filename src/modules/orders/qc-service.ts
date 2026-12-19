import { audit } from "@/modules/audit/service";
import {
  calculateRejectRate,
  validateQcInput,
  type QcInput,
} from "./qc-rules";
import * as repo from "./qc-repo";

export async function saveQualityControl(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
  qc: QcInput;
}) {
  const validation = validateQcInput(input.qc);
  if (!validation.isValid) throw new Error(validation.error ?? "Data QC tidak valid");

  const saved = await repo.saveQcRecordInDb({
    ...input,
    rejectRate: calculateRejectRate(
      input.qc.acceptedBySize,
      input.qc.rejectedBySize
    ),
  });
  await audit({
    entity: "ORDER",
    entityId: input.orderId,
    action: "QC_RECORDED",
    actorId: input.actorId,
    details: {
      qcRecordId: saved.record.id,
      result: input.qc.result,
      isReinspection: saved.record.isReinspection,
      releasedAmount: saved.release?.grossAmount.toString() ?? null,
    },
  });
  return saved;
}

export async function confirmOrderReceipt(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
}) {
  const result = await repo.confirmOrderReceiptInDb(input);
  await audit({
    entity: "ORDER",
    entityId: input.orderId,
    action: "ORDER_RECEIVED",
    actorId: input.actorId,
    details: { receivedAt: result.receivedAt.toISOString() },
  });
  return result;
}

export async function requestOrderRework(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
  dueAt: Date;
}) {
  if (!Number.isFinite(input.dueAt.getTime()) || input.dueAt <= new Date()) {
    throw new Error("Tenggat rework harus berada di masa depan");
  }
  await repo.setReworkDeadlineInDb(input);
  await audit({
    entity: "ORDER",
    entityId: input.orderId,
    action: "REWORK_REQUESTED",
    actorId: input.actorId,
    details: { dueAt: input.dueAt.toISOString() },
  });
}
