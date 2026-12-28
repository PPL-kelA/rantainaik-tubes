"use server";

import { auth } from "@/lib/auth";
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
  decisionNote: z.string().trim().min(1, "Catatan/alasan keputusan wajib diisi"),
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

export async function publishOrderFromAwardAction(rfqId: string) {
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

    const order = await createOrderFromWinners(rfqId, session.user.id);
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
