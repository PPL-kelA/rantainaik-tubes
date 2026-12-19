"use server";

import { auth } from "@/lib/auth";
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
  decisionNote: z.string().trim().min(1),
  materialScore: z.coerce.number().int().min(1).max(5),
  workmanshipScore: z.coerce.number().int().min(1).max(5),
  sizeScore: z.coerce.number().int().min(1).max(5),
  finishingScore: z.coerce.number().int().min(1).max(5),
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

    const existingWinners = input.rfqLotId
      ? await repo.countLotWinners(input.rfqLotId, quote.umkmOrgId)
      : 0;
    const sample = quote.sampleRequests.find(
      (item) => item.rfqLotId === input.rfqLotId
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
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Gagal menetapkan pemenang",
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
