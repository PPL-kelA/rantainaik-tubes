import { audit } from "@/modules/audit/service";
import { canAccessRfq, type RfqVisibility } from "@/modules/rfq/rules";
import * as repo from "./repo";
import {
  calculateComplianceSummary,
  calculateQuotationTotal,
  canReadQuotation,
  validateQuotation,
} from "./rules";
import type { SaveQuotationInput } from "./schema";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Ambil detail penawaran dengan penegakan kerahasiaan Q-04 di server.
 */
export async function getQuotationForViewer(params: {
  quotationId: string;
  viewerRole: "INDUSTRY" | "UMKM" | "ADMIN";
  viewerOrgId: string;
}) {
  const quotation = await repo.findQuotationById(params.quotationId);
  if (!quotation) {
    throw new Error("Penawaran tidak ditemukan");
  }

  const allowed = canReadQuotation({
    viewerRole: params.viewerRole,
    viewerOrgId: params.viewerOrgId,
    quotationOwnerOrgId: quotation.umkmOrgId,
    rfqOwnerOrgId: quotation.rfq.industryOrgId,
  });

  if (!allowed) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin melihat penawaran ini (Q-04)"
    );
  }

  return quotation;
}

/**
 * Simpan draft, kirim penawaran baru, atau kirim revisi penawaran (PBI-146..149).
 */
export async function saveOrSubmitQuotation(
  input: SaveQuotationInput,
  umkmOrgId: string,
  actorUserId: string,
  now: Date = new Date()
) {
  const rfq = await repo.getRfqForQuotation(input.rfqId);
  if (!rfq) {
    throw new Error("RFQ tidak ditemukan");
  }

  const umkmOrg = await repo.getUmkmOrgForQuotation(umkmOrgId);
  if (!umkmOrg || umkmOrg.type !== "UMKM") {
    throw new Error("Organisasi UMKM tidak valid");
  }

  // R-06: visibilitas RFQ undangan
  const invitedOrgIds = rfq.invitations.map((inv) => inv.umkmOrgId);
  if (
    !canAccessRfq(rfq.visibility as RfqVisibility, umkmOrgId, invitedOrgIds)
  ) {
    throw new Error(
      "Akses ditolak: RFQ ini bersifat undangan dan organisasi Anda belum diundang (R-06)"
    );
  }

  // Cek existing quotation jika edit draft / revisi
  const existing = input.quotationId
    ? await repo.findQuotationById(input.quotationId)
    : null;

  if (existing) {
    if (existing.umkmOrgId !== umkmOrgId) {
      throw new Error(
        "Akses ditolak: Anda tidak dapat mengubah penawaran milik UMKM lain (Q-04)"
      );
    }
    if (existing.rfqId !== rfq.id) {
      throw new Error("Penawaran tidak sesuai dengan RFQ yang dipilih");
    }
    if (
      ["ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"].includes(existing.status)
    ) {
      throw new Error(
        `Penawaran dengan status ${existing.status} tidak dapat diubah lagi`
      );
    }
  }

  const isRevision =
    existing !== null &&
    [
      "REVISION_REQUESTED",
      "NEEDS_CONFIRMATION",
      "SUBMITTED",
      "RESUBMITTED",
    ].includes(existing.status);

  const hasOpenLot =
    rfq.allocationMode === "LOT" &&
    rfq.lots.some((lot) => lot.status === "OPEN");

  // RFQ harus OPEN, atau AWARDED_PARTIAL selama masih ada lot OPEN (atau revisi resmi saat EVALUATING/SAMPLING)
  if (
    rfq.status !== "OPEN" &&
    !(rfq.status === "AWARDED_PARTIAL" && hasOpenLot) &&
    !(isRevision && ["EVALUATING", "SAMPLING"].includes(rfq.status))
  ) {
    throw new Error(
      `RFQ berstatus ${rfq.status} dan saat ini tidak menerima penawaran`
    );
  }

  // Pada RFQ AWARDED_PARTIAL, pastikan tidak ada lot yang sudah WON ikut ditawar ulang
  if (
    rfq.allocationMode === "LOT" &&
    rfq.status === "AWARDED_PARTIAL" &&
    input.lots &&
    input.lots.length > 0
  ) {
    for (const submittedLot of input.lots) {
      const target = rfq.lots.find((l) => l.id === submittedLot.rfqLotId);
      if (!target || target.status !== "OPEN") {
        throw new Error(
          `Lot ${target?.name ?? submittedLot.rfqLotId} sudah ditetapkan pemenangnya dan tidak dapat ditawar lagi.`
        );
      }
    }
  }

  const validUntilDate = new Date(input.validUntil);
  const fulfillableDate = new Date(input.fulfillableDate);
  if (Number.isNaN(validUntilDate.getTime())) {
    throw new Error("Tanggal masa berlaku penawaran tidak valid");
  }
  if (Number.isNaN(fulfillableDate.getTime())) {
    throw new Error("Tanggal sanggup kirim tidak valid");
  }

  // Hitung total kapasitas bulanan UMKM & komitmen aktif (Q-08)
  const monthlyCapacity = umkmOrg.capabilities.reduce(
    (sum, cap) => sum + (cap.monthlyCapacity ?? 0),
    0
  );
  const existingActiveCommitment = await repo.getUmkmActiveCapacityCommitment(
    umkmOrgId,
    existing?.id
  );

  // Bangun items & lots sesuai mode alokasi
  const rfqItemMap = new Map(rfq.items.map((it) => [it.id, it]));
  const rfqLotMap = new Map(rfq.lots.map((lot) => [lot.id, lot]));

  let normalizedItems = input.items.map((it) => {
    const rfqItem = rfqItemMap.get(it.rfqItemId);
    return {
      rfqItemId: it.rfqItemId,
      unitPrice: it.unitPrice,
      quantity: rfqItem ? rfqItem.totalQuantity : it.quantity,
      offeredMaterial: it.offeredMaterial,
      materialStatus: it.materialStatus,
      offeredDecoration: it.offeredDecoration ?? null,
    };
  });

  if (rfq.allocationMode === "LOT") {
    // Pastikan setiap lot yang dipilih benar-benar milik RFQ ini
    for (const lotInput of input.lots) {
      if (!rfqLotMap.has(lotInput.rfqLotId)) {
        throw new Error("Lot yang dipilih tidak ditemukan pada RFQ ini");
      }
    }

    // Cek duplikasi lot
    const uniqueLotIds = new Set(input.lots.map((l) => l.rfqLotId));
    if (uniqueLotIds.size !== input.lots.length) {
      throw new Error("Lot yang sama tidak boleh dipilih lebih dari sekali");
    }

    // Hitung representasi item agar list/evaluasi tetap punya subtotal konsisten
    if (rfq.items.length > 0 && input.lots.length > 0) {
      const totalLotQty = input.lots.reduce((sum, lot) => {
        const rfqLot = rfqLotMap.get(lot.rfqLotId);
        return sum + (rfqLot?.qtyTotal ?? 0);
      }, 0);
      const totalLotAmount = input.lots.reduce((sum, lot) => {
        const rfqLot = rfqLotMap.get(lot.rfqLotId);
        return sum + lot.unitPrice * (rfqLot?.qtyTotal ?? 0);
      }, 0);
      const weightedAvgUnitPrice =
        totalLotQty > 0 ? Math.round(totalLotAmount / totalLotQty) : 0;

      const primaryItem = rfq.items[0];
      normalizedItems = [
        {
          rfqItemId: primaryItem.id,
          unitPrice: weightedAvgUnitPrice,
          quantity: totalLotQty,
          offeredMaterial: input.lots.map((l) => l.materialSource).join(", "),
          materialStatus: "SESUAI",
          offeredDecoration: null,
        },
      ];
    }
  } else {
    // Mode TUNGGAL: pastikan item berasal dari RFQ ini
    for (const it of normalizedItems) {
      if (!rfqItemMap.has(it.rfqItemId)) {
        throw new Error("Item penawaran tidak sesuai dengan daftar item RFQ");
      }
    }
  }

  const totalItemQty =
    rfq.allocationMode === "LOT"
      ? input.lots.reduce(
          (sum, lot) => sum + (rfqLotMap.get(lot.rfqLotId)?.qtyTotal ?? 0),
          0
        )
      : normalizedItems.reduce((sum, it) => sum + it.quantity, 0);

  // Total nominal rupiah (integer)
  const itemsForCalc =
    rfq.allocationMode === "LOT"
      ? input.lots.map((lot) => ({
          unitPrice: lot.unitPrice,
          quantity: rfqLotMap.get(lot.rfqLotId)?.qtyTotal ?? 0,
        }))
      : normalizedItems.map((it) => ({
          unitPrice: it.unitPrice,
          quantity: it.quantity,
        }));

  const totalAmountNumber = calculateQuotationTotal(
    itemsForCalc,
    input.extraCosts.map((c) => ({ amount: c.amount, unit: c.unit })),
    totalItemQty
  );

  // Matriks kesesuaian (Q-06 / 7.4.3)
  const reqMap = new Map(rfq.requirements.map((r) => [r.id, r]));
  const compliancesForCalc = rfq.requirements.map((req) => {
    const answered = input.compliances.find((c) => c.requirementId === req.id);
    return {
      requirementId: req.id,
      isMandatory: req.isMandatory,
      answer: answered?.answer ?? ("SESUAI" as const),
      notes: answered?.notes ?? undefined,
    };
  });

  // Pastikan semua syarat dari input memang milik RFQ ini
  for (const comp of input.compliances) {
    if (!reqMap.has(comp.requirementId)) {
      throw new Error(
        "Referensi syarat RFQ pada matriks kesesuaian tidak valid"
      );
    }
  }

  const complianceSummary = calculateComplianceSummary(compliancesForCalc);

  // Hitung target lead time hari dari sekarang ke targetDeliveryDate RFQ
  const targetLeadTimeDays = Math.max(
    1,
    Math.ceil((rfq.targetDeliveryDate.getTime() - now.getTime()) / DAY_MS)
  );

  const effectiveAllocatedCapacity =
    rfq.allocationMode === "LOT" && input.lots.length > 0
      ? input.lots.reduce((sum, lot) => sum + lot.allocatedCapacity, 0)
      : input.allocatedCapacity;

  const effectiveLeadTimeDays =
    rfq.allocationMode === "LOT" && input.lots.length > 0
      ? Math.max(...input.lots.map((l) => l.leadTimeDays))
      : input.leadTimeDays;

  let warnings: string[] = [];

  if (input.intent === "SUBMIT") {
    const validation = validateQuotation(
      {
        umkmVerificationStatus: umkmOrg.verificationStatus,
        allocationMode: rfq.allocationMode,
        maxLotsPerUmkm: rfq.maxLotsPerUmkm,
        rfqQuotationDeadline: rfq.quotationDeadline,
        rfqTargetLeadTimeDays: targetLeadTimeDays,
        leadTimeDays: effectiveLeadTimeDays,
        monthlyCapacity,
        existingActiveCommitment,
        allocatedCapacity: effectiveAllocatedCapacity,
        items: itemsForCalc,
        extraCosts: input.extraCosts.map((c) => ({
          amount: c.amount,
          unit: c.unit,
        })),
        compliances: compliancesForCalc,
        lots: input.lots,
        totalItemQty,
      },
      now
    );

    if (!validation.isValid) {
      throw new Error(validation.errors.join(". "));
    }
    warnings = validation.warnings;
  } else {
    // Draft tetap tunduk pada Q-01 & tenggat BR-12
    if (umkmOrg.verificationStatus !== "VERIFIED") {
      throw new Error(
        "Hanya akun UMKM VERIFIED yang dapat menyimpan penawaran (Q-01)"
      );
    }
    if (now.getTime() > rfq.quotationDeadline.getTime()) {
      throw new Error(
        "Tenggat penawaran sudah lewat, penawaran terkunci (Q-05)"
      );
    }
  }

  const nextStatus =
    input.intent === "DRAFT"
      ? "DRAFT"
      : isRevision
        ? "RESUBMITTED"
        : "SUBMITTED";

  const nextVersion = existing
    ? isRevision
      ? existing.version + 1
      : existing.version
    : 1;

  const persistPayload: repo.PersistQuotationData = {
    rfqId: rfq.id,
    umkmOrgId,
    version: nextVersion,
    validUntil: validUntilDate,
    includePpn: input.includePpn,
    leadTimeDays: effectiveLeadTimeDays,
    allocatedCapacity: effectiveAllocatedCapacity,
    fulfillableDate,
    shippingBearer: input.shippingBearer || null,
    rejectPolicy: input.rejectPolicy || null,
    totalAmount: BigInt(totalAmountNumber),
    compliancePercent: complianceSummary.percent,
    notes: input.notes || null,
    status: nextStatus,
    items: normalizedItems.map((it) => ({
      rfqItemId: it.rfqItemId,
      unitPrice: BigInt(it.unitPrice),
      quantity: it.quantity,
      offeredMaterial: it.offeredMaterial,
      materialStatus: it.materialStatus,
      offeredDecoration: it.offeredDecoration,
    })),
    extraCosts: input.extraCosts.map((c) => ({
      name: c.name,
      amount: BigInt(c.amount),
      unit: c.unit,
    })),
    compliances: input.compliances.map((c) => ({
      requirementId: c.requirementId,
      answer: c.answer,
      notes: c.notes || null,
    })),
    lots:
      rfq.allocationMode === "LOT"
        ? input.lots.map((l) => ({
            rfqLotId: l.rfqLotId,
            unitPrice: BigInt(l.unitPrice),
            leadTimeDays: l.leadTimeDays,
            allocatedCapacity: l.allocatedCapacity,
            materialSource: l.materialSource,
            willingEqualPrice: l.willingEqualPrice,
            willingExtraLot: l.willingExtraLot,
          }))
        : [],
  };

  const saved = existing
    ? await repo.updateQuotationRecord(existing.id, persistPayload)
    : await repo.createQuotationRecord(persistPayload);

  await audit({
    actorId: actorUserId,
    action:
      input.intent === "DRAFT"
        ? "QUOTATION_DRAFT_SAVED"
        : isRevision
          ? "QUOTATION_RESUBMITTED"
          : "QUOTATION_SUBMITTED",
    entity: "Quotation",
    entityId: saved.id,
    details: {
      rfqId: rfq.id,
      rfqNumber: rfq.rfqNumber,
      version: saved.version,
      totalAmount: totalAmountNumber,
      compliancePercent: complianceSummary.percent,
      warningCount: warnings.length,
    },
  });

  return {
    quotationId: saved.id,
    rfqId: rfq.id,
    rfqNumber: rfq.rfqNumber,
    status: saved.status,
    version: saved.version,
    totalAmount: totalAmountNumber,
    compliancePercent: complianceSummary.percent,
    sesuaiCount: complianceSummary.sesuaiCount,
    totalRequirements: complianceSummary.totalCount,
    warnings,
  };
}

/**
 * Tarik penawaran aktif sebelum ada penetapan pemenang.
 */
export async function withdrawQuotation(
  quotationId: string,
  umkmOrgId: string,
  actorUserId: string
) {
  const existing = await repo.findQuotationById(quotationId);
  if (!existing) {
    throw new Error("Penawaran tidak ditemukan");
  }
  if (existing.umkmOrgId !== umkmOrgId) {
    throw new Error(
      "Akses ditolak: Anda tidak dapat menarik penawaran milik UMKM lain (Q-04)"
    );
  }
  if (
    ["ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"].includes(existing.status)
  ) {
    throw new Error(
      `Penawaran dengan status ${existing.status} tidak dapat ditarik`
    );
  }

  const updated = await repo.updateQuotationStatus(quotationId, "WITHDRAWN");

  await audit({
    actorId: actorUserId,
    action: "QUOTATION_WITHDRAWN",
    entity: "Quotation",
    entityId: quotationId,
    details: { rfqId: existing.rfqId, rfqNumber: existing.rfq.rfqNumber },
  });

  return updated;
}

/**
 * Konfirmasi tetap berlaku setelah Addendum RFQ diterbitkan (Q-07).
 */
export async function confirmQuotationAddendum(
  quotationId: string,
  umkmOrgId: string,
  actorUserId: string,
  now: Date = new Date()
) {
  const existing = await repo.findQuotationById(quotationId);
  if (!existing) {
    throw new Error("Penawaran tidak ditemukan");
  }
  if (existing.umkmOrgId !== umkmOrgId) {
    throw new Error(
      "Akses ditolak: Anda tidak dapat mengonfirmasi penawaran milik UMKM lain (Q-04)"
    );
  }
  if (existing.status !== "NEEDS_CONFIRMATION") {
    throw new Error("Penawaran ini tidak sedang menunggu konfirmasi addendum");
  }
  if (now.getTime() > existing.rfq.quotationDeadline.getTime()) {
    throw new Error("Tenggat penawaran sudah lewat (Q-05)");
  }

  const updated = await repo.updateQuotationStatus(quotationId, "SUBMITTED");

  await audit({
    actorId: actorUserId,
    action: "QUOTATION_ADDENDUM_CONFIRMED",
    entity: "Quotation",
    entityId: quotationId,
    details: { rfqId: existing.rfqId, rfqNumber: existing.rfq.rfqNumber },
  });

  return updated;
}
