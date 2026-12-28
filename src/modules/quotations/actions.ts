"use server";

import { auth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { revalidatePath } from "next/cache";
import {
  confirmQuotationAddendumSchema,
  saveQuotationSchema,
  withdrawQuotationSchema,
} from "./schema";
import * as service from "./service";

export async function saveQuotationAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Sesi tidak valid, silakan masuk kembali",
      };
    }

    if (session.user.role !== "UMKM") {
      return {
        success: false as const,
        error: "Hanya akun UMKM yang dapat mengirim penawaran",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return {
        success: false as const,
        error: "Organisasi UMKM tidak ditemukan",
      };
    }

    const parsed = saveQuotationSchema.parse(rawInput);
    const result = await service.saveOrSubmitQuotation(
      parsed,
      orgId,
      session.user.id
    );

    revalidatePath("/umkm");
    revalidatePath("/umkm/penawaran");
    revalidatePath(`/umkm/rfq/${result.rfqId}`);
    revalidatePath(`/umkm/rfq/${result.rfqNumber}`);
    revalidatePath(`/umkm/rfq/${result.rfqNumber}/penawaran`);
    revalidatePath("/industri");
    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${result.rfqId}`);
    revalidatePath(`/industri/rfq/${result.rfqNumber}`);

    return {
      success: true as const,
      ...result,
    };
  } catch (err: unknown) {
    console.error("[quotations] gagal menyimpan/mengirim penawaran:", err);
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal menyimpan penawaran"),
    };
  }
}

export async function withdrawQuotationAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Sesi tidak valid" };
    }

    if (session.user.role !== "UMKM") {
      return {
        success: false,
        error: "Hanya akun UMKM yang dapat menarik penawaran",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi UMKM tidak ditemukan" };
    }

    const parsed = withdrawQuotationSchema.parse(rawInput);
    const updated = await service.withdrawQuotation(
      parsed.quotationId,
      orgId,
      session.user.id
    );

    revalidatePath("/umkm");
    revalidatePath("/umkm/penawaran");
    revalidatePath(`/umkm/rfq/${updated.rfqId}`);
    revalidatePath("/industri/penawaran");
    revalidatePath(`/industri/rfq/${updated.rfqId}`);

    return { success: true };
  } catch (err: unknown) {
    console.error("[quotations] gagal menarik penawaran:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal menarik penawaran"),
    };
  }
}

export async function confirmQuotationAddendumAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Sesi tidak valid" };
    }

    if (session.user.role !== "UMKM") {
      return {
        success: false,
        error: "Hanya akun UMKM yang dapat mengonfirmasi penawaran",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi UMKM tidak ditemukan" };
    }

    const parsed = confirmQuotationAddendumSchema.parse(rawInput);
    const updated = await service.confirmQuotationAddendum(
      parsed.quotationId,
      orgId,
      session.user.id
    );

    revalidatePath("/umkm/penawaran");
    revalidatePath(`/umkm/rfq/${updated.rfqId}`);
    revalidatePath("/industri/penawaran");

    return { success: true };
  } catch (err: unknown) {
    console.error("[quotations] gagal mengonfirmasi addendum:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal mengonfirmasi penawaran"),
    };
  }
}
