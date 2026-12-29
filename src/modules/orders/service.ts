import { audit } from "@/modules/audit/service";
import { loadPlatformConfig } from "@/modules/admin/service";
import {
  milestoneEvidenceRequired,
  transitionMilestone,
  validateSubOrderTotals,
} from "./rules";
import * as repo from "./repo";

export async function createOrderFromWinners(
  rfqId: string,
  actorId?: string | null,
  preferredQuotationId?: string
) {
  const rfq = await repo.findRfqAwardWinners(rfqId);
  if (!rfq) throw new Error("RFQ tidak ditemukan");
  if (rfq.status !== "AWARDED" && rfq.status !== "AWARDED_PARTIAL") {
    throw new Error("RFQ belum memiliki penetapan pemenang");
  }

  // Hanya lewati pembuatan order pada mode TUNGGAL.
  // Pada mode LOT (AWARDED_PARTIAL), lot baru yang baru ditetapkan pemenangnya tetap dibuatkan sub-order independen.
  if (rfq.allocationMode === "TUNGGAL") {
    const existing = await repo.findOrderByRfq(rfqId);
    if (existing) return existing;
  }

  const config = await loadPlatformConfig();
  const winners: Array<{
    quotationId: string;
    umkmOrgId: string;
    rfqLotId: string | null;
    totalAmount: bigint;
    snapshot: object;
  }> = [];

  if (rfq.allocationMode === "LOT") {
    for (const quotation of rfq.quotations) {
      for (const lotAward of quotation.lots) {
        if (lotAward.status !== "WON") continue;
        const lot = rfq.lots.find((item) => item.id === lotAward.rfqLotId);
        if (!lot) throw new Error("Lot pemenang tidak ditemukan");
        winners.push({
          quotationId: quotation.id,
          umkmOrgId: quotation.umkmOrgId,
          rfqLotId: lot.id,
          totalAmount: lotAward.unitPrice * BigInt(lot.qtyTotal),
          snapshot: {
            rfqNumber: rfq.rfqNumber,
            lotName: lot.name,
            unitPrice: lotAward.unitPrice.toString(),
            leadTimeDays: lotAward.leadTimeDays,
          },
        });
      }
    }
  } else {
    const winner = rfq.quotations.find(
      (quotation) => quotation.status === "ACCEPTED"
    );
    if (winner) {
      winners.push({
        quotationId: winner.id,
        umkmOrgId: winner.umkmOrgId,
        rfqLotId: null,
        totalAmount: winner.totalAmount,
        snapshot: {
          rfqNumber: rfq.rfqNumber,
          totalAmount: winner.totalAmount.toString(),
          leadTimeDays: winner.leadTimeDays,
        },
      });
    }
  }

  if (!winners.length)
    throw new Error("Tidak ada pemenang yang dapat dibuat menjadi order");
  const total = winners.reduce(
    (sum, winner) => sum + winner.totalAmount,
    BigInt(0)
  );
  const validation = validateSubOrderTotals(
    Number(total),
    winners.map((winner) => Number(winner.totalAmount))
  );
  if (!validation.isValid)
    throw new Error(validation.error ?? "Total sub-order tidak valid");

  const now = Date.now();
  const milestones = [
    {
      stage: "BAHAN_TIBA",
      sequence: 1,
      dueAt: new Date(
        now + config.params.autoConfirmMaterialHours * 60 * 60 * 1000
      ),
    },
    { stage: "START_CUTTING", sequence: 2, dueAt: rfq.targetDeliveryDate },
    { stage: "START_SEWING", sequence: 3, dueAt: rfq.targetDeliveryDate },
    { stage: "QC_INTERNAL", sequence: 4, dueAt: rfq.targetDeliveryDate },
    { stage: "SIAP_KIRIM", sequence: 5, dueAt: rfq.targetDeliveryDate },
  ];

  const order = await repo.createOrders({
    rfqId,
    allocationMode: rfq.allocationMode,
    targetDeliveryAt: rfq.targetDeliveryDate,
    preferredQuotationId,
    winners,
    milestones,
  });
  await audit({
    entity: "ORDER",
    entityId: order.id,
    action: "ORDER_CREATED",
    actorId,
    details: { rfqId, subOrderCount: winners.length },
  });
  return order;
}

export async function transitionOrderMilestone(
  milestoneId: string,
  from:
    | "PENDING"
    | "FUNDED"
    | "IN_PRODUCTION"
    | "QC"
    | "RELEASED"
    | "CANCELLED"
    | "DISPUTED",
  event:
    | "FUNDED"
    | "START_PRODUCTION"
    | "QC_READY"
    | "RELEASE"
    | "CANCEL"
    | "DISPUTE",
  evidenceUrl?: string,
  evidenceNote?: string,
  stage = "",
  actorId?: string | null
) {
  const next = transitionMilestone(from, event) as
    "FUNDED" | "IN_PRODUCTION" | "QC" | "RELEASED" | "CANCELLED" | "DISPUTED";
  if (milestoneEvidenceRequired(stage) && !evidenceUrl) {
    throw new Error("Bukti foto wajib diunggah sebelum transisi milestone");
  }
  const milestone = await repo.transitionMilestoneInDb(
    milestoneId,
    next,
    evidenceUrl,
    evidenceNote
  );
  await audit({
    entity: "MILESTONE",
    entityId: milestoneId,
    action: "MILESTONE_TRANSITION",
    actorId,
    details: { from, to: next, stage },
  });
  return milestone;
}
