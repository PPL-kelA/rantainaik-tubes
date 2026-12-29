"use server";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toUserMessage } from "@/lib/errors";
import { audit } from "@/modules/audit/service";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as repo from "./evaluation-repo";
import { canTransitionSampleStatus, validateLotAward } from "./evaluation";
import { createOrderFromWinners } from "@/modules/orders/service";

const shortlistSchema = z.object({
  rfqId: z.string().min(1),
  rfqLotId: z.string().nullable().optional(),
  quotationId: z.string().min(1),
  umkmOrgId: z.string().min(1),
  shortlisted: z.boolean(),
});

const awardSchema = z.object({
  rfqId: z.string().min(1),
  rfqLotId: z.string().optional(),
  quotationId: z.string().min(1),
  status: z.enum(["WON", "BACKUP", "REJECTED"]),
});

const submitSampleSchema = z.object({
  sampleRequestId: z.string().min(1),
  trackingNumber: z.string().trim().min(3),
  documentationUrl: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

const decideSampleSchema = z.object({
  sampleRequestId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  decisionNote: z
    .string()
    .trim()
    .min(1, "Catatan/alasan keputusan wajib diisi"),
  materialScore: z.coerce.number().int().min(1).max(5),
  workmanshipScore: z.coerce.number().int().min(1).max(5),
  sizeScore: z.coerce.number().int().min(1).max(5),
  finishingScore: z.coerce.number().int().min(1).max(5),
});

const requestRevisionSchema = z.object({
  rfqId: z.string().min(1),
  quotationId: z.string().min(1),
  revisionNote: z
    .string()
    .trim()
    .min(5, "Catatan revisi minimal 5 karakter")
    .max(1000),
});

const rejectQuotationSchema = z.object({
  rfqId: z.string().min(1),
  quotationId: z.string().min(1),
});

const requestSampleSchema = z.object({
  rfqId: z.string().min(1),
  rfqLotId: z.string().nullable().optional(),
  quotationId: z.string().min(1),
  deadlineDays: z.coerce.number().int().min(1).max(30).default(7),
});

export async function toggleShortlistAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya industri pemilik RFQ yang dapat mengubah shortlist",
      };
    }
    const input = shortlistSchema.parse(rawInput);
    const rfq = await repo.getIndustryRfqForEvaluation(
      input.rfqId,
      session.user.organizationId
    );
    if (!rfq)
      return {
        success: false,
        error: "RFQ tidak ditemukan atau bukan milik industri ini",
      };

    if (input.shortlisted) {
      await repo.addQuotationShortlist({
        rfqId: input.rfqId,
        rfqLotId: input.rfqLotId ?? null,
        quotationId: input.quotationId,
        umkmOrgId: input.umkmOrgId,
      });
    } else {
      await repo.removeQuotationShortlist({
        rfqId: input.rfqId,
        rfqLotId: input.rfqLotId ?? null,
        quotationId: input.quotationId,
      });
    }

    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${input.rfqId}`);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Gagal mengubah shortlist",
    };
  }
}

export async function setLotAwardAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya industri pemilik RFQ yang dapat menetapkan pemenang",
      };
    }
    const input = awardSchema.parse(rawInput);
    const rfq = await repo.getIndustryRfqForEvaluation(
      input.rfqId,
      session.user.organizationId
    );
    if (!rfq)
      return {
        success: false,
        error: "RFQ tidak ditemukan atau bukan milik industri ini",
      };

    const quotations = await repo.listIndustryEvaluationQuotations(
      session.user.organizationId,
      input.rfqId
    );
    const quote = quotations.find((item) => item.id === input.quotationId);
    if (!quote)
      return {
        success: false,
        error: "Penawaran tidak ditemukan untuk RFQ ini",
      };

    if (rfq.allocationMode === "LOT" && !input.rfqLotId) {
      return { success: false, error: "Lot wajib dipilih pada RFQ mode LOT" };
    }
    const lot = input.rfqLotId
      ? rfq.lots.find((item) => item.id === input.rfqLotId)
      : null;
    if (rfq.allocationMode === "LOT" && !lot) {
      return { success: false, error: "Lot tidak ditemukan pada RFQ ini" };
    }

    const existingWinners =
      rfq.allocationMode === "LOT"
        ? await repo.countUmkmWonLotsInRfq(input.rfqId, quote.umkmOrgId)
        : await repo.countRfqWonQuotations(input.rfqId);
    const sample = quote.sampleRequests.find(
      (item) => (item.rfqLotId ?? null) === (input.rfqLotId ?? null)
    );
    const validation = validateLotAward({
      allocationMode: rfq.allocationMode,
      lotQty: lot?.qtyTotal ?? 1,
      umkmMonthlyCapacity: 0,
      umkmAllocatedCapacity: 0,
      existingLotWinnerCount: existingWinners,
      maxLotsPerUmkm: rfq.maxLotsPerUmkm,
      needSample: rfq.needSample,
      sampleStatus: sample?.status,
    });
    if (!validation.isValid && input.status === "WON") {
      return { success: false, error: validation.errors.join("; ") };
    }

    if (rfq.allocationMode === "LOT") {
      await repo.setLotAward({ ...input, rfqLotId: input.rfqLotId as string });
    } else {
      await repo.setQuotationWinner(input.rfqId, input.quotationId);
    }
    if (input.status === "WON") {
      if (rfq.allocationMode === "TUNGGAL") {
        await createOrderFromWinners(input.rfqId, session.user.id);
      } else {
        const unawardedLots = await repo.countUnawardedLots(input.rfqId);
        if (unawardedLots === 0) {
          await createOrderFromWinners(input.rfqId, session.user.id);
        }
      }
    }
    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${input.rfqId}`);
    revalidatePath("/industri/order");
    revalidatePath("/umkm/penawaran");
    revalidatePath("/umkm/order");
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: toUserMessage(error, "Gagal menetapkan pemenang"),
    };
  }
}

export async function publishOrderFromAwardAction(
  rfqId: string,
  preferredQuotationId?: string
) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya industri pemilik RFQ yang dapat menerbitkan PO / Order",
      };
    }

    const rfq = await repo.getIndustryRfqForEvaluation(
      rfqId,
      session.user.organizationId
    );
    if (!rfq) {
      return {
        success: false,
        error: "RFQ tidak ditemukan atau bukan milik industri ini",
      };
    }

    const order = await createOrderFromWinners(
      rfqId,
      session.user.id,
      preferredQuotationId
    );
    revalidatePath("/industri/penawaran");
    revalidatePath("/industri/order");
    revalidatePath(`/industri/rfq/${rfqId}`);
    revalidatePath("/umkm/order");
    revalidatePath("/umkm/penawaran");
    return { success: true, orderId: order.id };
  } catch (error) {
    return {
      success: false,
      error: toUserMessage(error, "Gagal menerbitkan PO / Order"),
    };
  }
}

export async function requestRevisionAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya industri pemilik RFQ yang dapat meminta revisi",
      };
    }

    const input = requestRevisionSchema.parse(rawInput);
    const rfq = await repo.getIndustryRfqForEvaluation(
      input.rfqId,
      session.user.organizationId
    );
    if (!rfq) {
      return {
        success: false,
        error: "RFQ tidak ditemukan atau bukan milik industri ini",
      };
    }

    const quotations = await repo.listIndustryEvaluationQuotations(
      session.user.organizationId,
      input.rfqId
    );
    const quote = quotations.find((item) => item.id === input.quotationId);
    if (!quote) {
      return {
        success: false,
        error: "Penawaran tidak ditemukan pada RFQ ini",
      };
    }

    // BR-03: maksimal 1 putaran revisi per penawaran
    const prevTerms =
      quote.requestedTerms && typeof quote.requestedTerms === "object"
        ? (quote.requestedTerms as Record<string, unknown>)
        : null;
    if (prevTerms?.revisionRequestedAt || quote.version > 1) {
      return {
        success: false,
        error:
          "Permintaan revisi hanya diperbolehkan 1 putaran per penawaran (BR-03)",
      };
    }

    if (
      !["SUBMITTED", "SHORTLISTED", "NEEDS_CONFIRMATION"].includes(quote.status)
    ) {
      return {
        success: false,
        error: `Penawaran berstatus ${quote.status} tidak dapat diminta revisi`,
      };
    }

    const revisionDueAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    await repo.requestQuotationRevision({
      quotationId: input.quotationId,
      revisionNote: input.revisionNote,
      revisionDueAt,
    });

    await audit({
      entity: "Quotation",
      entityId: input.quotationId,
      action: "QUOTATION_REVISION_REQUESTED",
      actorId: session.user.id,
      details: {
        rfqId: input.rfqId,
        revisionNote: input.revisionNote,
        revisionDueAt: revisionDueAt.toISOString(),
      },
    });

    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${input.rfqId}`);
    revalidatePath("/umkm/penawaran");
    return {
      success: true,
      revisionDueAt: revisionDueAt.toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      error: toUserMessage(error, "Gagal mengirim permintaan revisi"),
    };
  }
}

export async function rejectQuotationAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya industri pemilik RFQ yang dapat menolak penawaran",
      };
    }

    const input = rejectQuotationSchema.parse(rawInput);
    const rfq = await repo.getIndustryRfqForEvaluation(
      input.rfqId,
      session.user.organizationId
    );
    if (!rfq) {
      return {
        success: false,
        error: "RFQ tidak ditemukan atau bukan milik industri ini",
      };
    }

    const quotations = await repo.listIndustryEvaluationQuotations(
      session.user.organizationId,
      input.rfqId
    );
    const quote = quotations.find((item) => item.id === input.quotationId);
    if (!quote) {
      return {
        success: false,
        error: "Penawaran tidak ditemukan pada RFQ ini",
      };
    }

    if (["ACCEPTED", "REJECTED", "WITHDRAWN"].includes(quote.status)) {
      return {
        success: false,
        error: `Penawaran berstatus ${quote.status} tidak dapat ditolak lagi`,
      };
    }

    await repo.rejectQuotationRecord(input.quotationId);

    await audit({
      entity: "Quotation",
      entityId: input.quotationId,
      action: "QUOTATION_REJECTED",
      actorId: session.user.id,
      details: { rfqId: input.rfqId },
    });

    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${input.rfqId}`);
    revalidatePath("/umkm/penawaran");
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: toUserMessage(error, "Gagal menolak penawaran"),
    };
  }
}

export async function requestSampleAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya industri pemilik RFQ yang dapat meminta sampel",
      };
    }

    const input = requestSampleSchema.parse(rawInput);
    const rfq = await repo.getIndustryRfqForEvaluation(
      input.rfqId,
      session.user.organizationId
    );
    if (!rfq) {
      return {
        success: false,
        error: "RFQ tidak ditemukan atau bukan milik industri ini",
      };
    }

    const quotations = await repo.listIndustryEvaluationQuotations(
      session.user.organizationId,
      input.rfqId
    );
    const quote = quotations.find((item) => item.id === input.quotationId);
    if (!quote) {
      return {
        success: false,
        error: "Penawaran tidak ditemukan pada RFQ ini",
      };
    }

    const rfqLotId = input.rfqLotId ?? null;
    const existing = await repo.findExistingSampleRequest({
      quotationId: input.quotationId,
      rfqLotId,
    });
    if (existing) {
      return {
        success: false,
        error: `Permintaan sampel aktif sudah ada (status: ${existing.status})`,
      };
    }

    const deadline = new Date(
      Date.now() + input.deadlineDays * 24 * 60 * 60 * 1000
    );
    const created = await repo.createSampleRequest({
      rfqId: input.rfqId,
      rfqLotId,
      quotationId: input.quotationId,
      umkmOrgId: quote.umkmOrgId,
      deadline,
    });

    await audit({
      entity: "SampleRequest",
      entityId: created.id,
      action: "SAMPLE_REQUESTED",
      actorId: session.user.id,
      details: {
        rfqId: input.rfqId,
        quotationId: input.quotationId,
        rfqLotId,
        deadline: deadline.toISOString(),
      },
    });

    revalidatePath("/industri/penawaran");
    revalidatePath("/industri/sampel");
    revalidatePath("/umkm/sampel");
    revalidatePath("/umkm/penawaran");
    return { success: true, sampleRequestId: created.id };
  } catch (error) {
    return {
      success: false,
      error: toUserMessage(error, "Gagal membuat permintaan sampel"),
    };
  }
}

export async function submitSampleAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "UMKM" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya UMKM pemilik penawaran yang dapat mengirim sampel",
      };
    }
    const input = submitSampleSchema.parse(rawInput);
    const request = await repo.getSampleRequest(input.sampleRequestId);
    if (!request || request.umkmOrgId !== session.user.organizationId) {
      return {
        success: false,
        error:
          "Permintaan sampel tidak ditemukan atau bukan milik organisasi ini",
      };
    }
    if (!canTransitionSampleStatus(request.status, "SUBMITTED")) {
      return {
        success: false,
        error: "Status sampel saat ini tidak dapat dikirim",
      };
    }

    await repo.submitSample(input);
    revalidatePath("/umkm/penawaran");
    revalidatePath("/umkm/sampel");
    revalidatePath("/industri/penawaran");
    revalidatePath("/industri/sampel");
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal mengirim sampel",
    };
  }
}

export async function decideSampleAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false,
        error: "Hanya industri pemilik RFQ yang dapat memutuskan sampel",
      };
    }
    const input = decideSampleSchema.parse(rawInput);
    const request = await repo.getSampleRequest(input.sampleRequestId);
    if (!request)
      return { success: false, error: "Permintaan sampel tidak ditemukan" };

    const rfq = await repo.getIndustryRfqForEvaluation(
      request.rfqId,
      session.user.organizationId
    );
    if (!rfq)
      return { success: false, error: "RFQ sampel bukan milik industri ini" };
    if (!canTransitionSampleStatus(request.status, input.decision)) {
      return {
        success: false,
        error: "Status sampel saat ini tidak dapat diputuskan",
      };
    }

    await repo.decideSample(input);
    revalidatePath("/industri/penawaran");
    revalidatePath("/industri/sampel");
    revalidatePath("/umkm/sampel");
    revalidatePath("/umkm/penawaran");
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menyimpan keputusan sampel",
    };
  }
}

const offerOpenLotSchema = z.object({
  rfqId: z.string().min(1),
  targetLotId: z.string().min(1),
  umkmOrgId: z.string().min(1),
  note: z.string().trim().max(500).optional(),
});

export async function offerOpenLotAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false as const,
        error: "Hanya industri pemilik RFQ yang dapat menawarkan lot terbuka.",
      };
    }
    const input = offerOpenLotSchema.parse(rawInput);
    const rfq = await db.rfq.findFirst({
      where: { id: input.rfqId, industryOrgId: session.user.organizationId },
      include: {
        industryOrg: { select: { name: true, city: true } },
        lots: true,
      },
    });
    if (!rfq) {
      return {
        success: false as const,
        error: "RFQ tidak ditemukan atau bukan milik industri ini.",
      };
    }
    const targetLot = rfq.lots.find((l) => l.id === input.targetLotId);
    if (!targetLot || targetLot.status !== "OPEN") {
      return {
        success: false as const,
        error: "Lot tujuan tidak ditemukan atau sudah memiliki pemenang.",
      };
    }
    const umkmOrg = await db.organization.findFirst({
      where: { id: input.umkmOrgId, type: "UMKM" },
      select: { id: true, name: true },
    });
    if (!umkmOrg) {
      return {
        success: false as const,
        error: "Mitra UMKM tidak ditemukan.",
      };
    }

    // Pastikan akses undangan tersedia meski RFQ bersifat UNDANGAN
    const existingInvite = await db.rfqInvitation.findFirst({
      where: { rfqId: rfq.id, umkmOrgId: umkmOrg.id },
      select: { id: true },
    });
    if (!existingInvite) {
      await db.rfqInvitation.create({
        data: { rfqId: rfq.id, umkmOrgId: umkmOrg.id },
      });
    }

    await audit({
      entity: "RFQ_LOT",
      entityId: targetLot.id,
      action: "OPEN_LOT_OFFERED",
      actorId: session.user.id,
      details: {
        rfqId: rfq.id,
        rfqNumber: rfq.rfqNumber,
        rfqTitle: rfq.title,
        industryOrgId: session.user.organizationId,
        industryOrgName: rfq.industryOrg.name,
        umkmOrgId: umkmOrg.id,
        umkmOrgName: umkmOrg.name,
        lotName: targetLot.name,
        qtyTotal: targetLot.qtyTotal,
        note: input.note?.trim() || null,
      },
    });

    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${rfq.id}`);
    revalidatePath("/umkm/rfq");
    revalidatePath(`/umkm/rfq/${rfq.rfqNumber}`);
    return {
      success: true as const,
      lotName: targetLot.name,
      umkmOrgName: umkmOrg.name,
    };
  } catch (error) {
    return {
      success: false as const,
      error: toUserMessage(error, "Gagal mengirim tawaran lot terbuka."),
    };
  }
}

const splitLotSchema = z.object({
  rfqId: z.string().min(1),
  rfqLotId: z.string().min(1),
  firstLotName: z.string().trim().min(1, "Nama sub-lot 1 wajib diisi").max(20),
  secondLotName: z.string().trim().min(1, "Nama sub-lot 2 wajib diisi").max(20),
  firstSharePercent: z.coerce.number().int().min(10).max(90).default(50),
});

export async function splitLotAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (session?.user?.role !== "INDUSTRY" || !session.user.organizationId) {
      return {
        success: false as const,
        error: "Hanya industri pemilik RFQ yang dapat memecah lot.",
      };
    }
    const input = splitLotSchema.parse(rawInput);
    if (
      input.firstLotName.toLowerCase() === input.secondLotName.toLowerCase()
    ) {
      return {
        success: false as const,
        error: "Nama kedua sub-lot harus berbeda.",
      };
    }

    const rfq = await db.rfq.findFirst({
      where: { id: input.rfqId, industryOrgId: session.user.organizationId },
      include: {
        lots: {
          include: {
            sizes: true,
            orders: { select: { id: true } },
            sampleRequests: { select: { id: true } },
          },
        },
      },
    });
    if (!rfq) {
      return {
        success: false as const,
        error: "RFQ tidak ditemukan atau bukan milik industri ini.",
      };
    }
    const targetLot = rfq.lots.find((l) => l.id === input.rfqLotId);
    if (!targetLot || targetLot.status !== "OPEN") {
      return {
        success: false as const,
        error: "Hanya lot berstatus OPEN yang dapat dipecah.",
      };
    }
    if (targetLot.orders.length > 0) {
      return {
        success: false as const,
        error: "Lot yang sudah memiliki order tidak dapat dipecah.",
      };
    }
    if (targetLot.qtyTotal < 2) {
      return {
        success: false as const,
        error: "Kuantitas lot terlalu kecil untuk dipecah (minimal 2 pcs).",
      };
    }

    const existingNames = new Set(
      rfq.lots.map((l) => l.name.trim().toLowerCase())
    );
    if (
      existingNames.has(input.firstLotName.toLowerCase()) ||
      existingNames.has(input.secondLotName.toLowerCase())
    ) {
      return {
        success: false as const,
        error: "Nama sub-lot sudah digunakan pada RFQ ini.",
      };
    }

    // Bagi setiap baris ukuran/item secara presisi agar total tetap sama persis
    const firstSizes: Array<{
      rfqItemId: string;
      size: string;
      quantity: number;
    }> = [];
    const secondSizes: Array<{
      rfqItemId: string;
      size: string;
      quantity: number;
    }> = [];

    for (const s of targetLot.sizes) {
      const q1 = Math.floor((s.quantity * input.firstSharePercent) / 100);
      const q2 = s.quantity - q1;
      if (q1 > 0) {
        firstSizes.push({ rfqItemId: s.rfqItemId, size: s.size, quantity: q1 });
      }
      if (q2 > 0) {
        secondSizes.push({
          rfqItemId: s.rfqItemId,
          size: s.size,
          quantity: q2,
        });
      }
    }

    const firstQty = firstSizes.reduce((sum, s) => sum + s.quantity, 0);
    const secondQty = secondSizes.reduce((sum, s) => sum + s.quantity, 0);
    if (firstQty < 1 || secondQty < 1) {
      return {
        success: false as const,
        error:
          "Pembagian persentase menghasilkan sub-lot bernilai 0 pcs. Sesuaikan persentase pembagian.",
      };
    }

    const existingRefsCount = await db.quotationLot.count({
      where: { rfqLotId: targetLot.id },
    });
    const shouldKeepAsEmpty =
      existingRefsCount > 0 || targetLot.sampleRequests.length > 0;

    await db.$transaction(
      async (tx) => {
        await tx.rfqLot.create({
          data: {
            rfqId: rfq.id,
            name: input.firstLotName,
            qtyTotal: firstQty,
            targetDeliveryDate: targetLot.targetDeliveryDate,
            status: "OPEN",
            sizes: { create: firstSizes },
          },
        });
        await tx.rfqLot.create({
          data: {
            rfqId: rfq.id,
            name: input.secondLotName,
            qtyTotal: secondQty,
            targetDeliveryDate: targetLot.targetDeliveryDate,
            status: "OPEN",
            sizes: { create: secondSizes },
          },
        });

        if (shouldKeepAsEmpty) {
          await tx.rfqLot.update({
            where: { id: targetLot.id },
            data: { status: "EMPTY" },
          });
        } else {
          await tx.rfqLot.delete({ where: { id: targetLot.id } });
        }

        // Pastikan RFQ tetap terbuka / partial karena sub-lot baru berstatus OPEN
        if (rfq.status === "AWARDED") {
          await tx.rfq.update({
            where: { id: rfq.id },
            data: { status: "AWARDED_PARTIAL" },
          });
        }
      },
      { maxWait: 10000, timeout: 25000 }
    );

    await audit({
      entity: "RFQ_LOT",
      entityId: targetLot.id,
      action: "LOT_SPLIT",
      actorId: session.user.id,
      details: {
        rfqId: rfq.id,
        rfqNumber: rfq.rfqNumber,
        originalLotName: targetLot.name,
        originalQty: targetLot.qtyTotal,
        subLots: [
          { name: input.firstLotName, qty: firstQty },
          { name: input.secondLotName, qty: secondQty },
        ],
      },
    });

    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${rfq.id}`);
    revalidatePath("/umkm/rfq");
    revalidatePath(`/umkm/rfq/${rfq.rfqNumber}`);
    return {
      success: true as const,
      firstLotName: input.firstLotName,
      firstQty,
      secondLotName: input.secondLotName,
      secondQty,
    };
  } catch (error) {
    return {
      success: false as const,
      error: toUserMessage(error, "Gagal memecah lot."),
    };
  }
}
