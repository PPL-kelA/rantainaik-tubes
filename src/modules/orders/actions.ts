"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { storageProvider } from "@/lib/storage";
import { requireRole } from "@/modules/auth/rules";
import {
  confirmOrderReceipt,
  requestOrderRework,
  saveQualityControl,
} from "./qc-service";
import { cancelOrderBeforeMaterial } from "./cancellation-service";
import { qcInputSchema, qcSubmissionSchema } from "./qc-schema";
import { calculateAndSaveReadiness } from "@/modules/readiness/service";
import { refreshBuyerReputation } from "@/modules/organizations/buyer-reputation";

export async function confirmOrderReceiptAction(orderId: string) {
  const session = await auth();
  if (!session?.user)
    return { success: false as const, error: "Silakan masuk terlebih dahulu." };

  try {
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) throw new Error("Organisasi industri tidak ditemukan");
    const result = await confirmOrderReceipt({
      orderId,
      industryOrgId,
      actorId: session.user.id,
    });
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
    return {
      success: true as const,
      receivedAt: result.receivedAt.toISOString(),
    };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mengonfirmasi penerimaan.",
    };
  }
}

export async function requestOrderReworkAction(input: {
  orderId: string;
  dueAt: string;
}) {
  const session = await auth();
  if (!session?.user)
    return { success: false as const, error: "Silakan masuk terlebih dahulu." };

  try {
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) throw new Error("Organisasi industri tidak ditemukan");
    const dueAt = new Date(input.dueAt);
    await requestOrderRework({
      orderId: input.orderId,
      industryOrgId,
      actorId: session.user.id,
      dueAt,
    });
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${input.orderId}`);
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal meminta perbaikan.",
    };
  }
}

export async function saveQcAction(formData: FormData) {
  const session = await auth();
  if (!session?.user)
    return { success: false as const, error: "Silakan masuk terlebih dahulu." };

  const uploadedUrls: string[] = [];
  let qcSaved = false;
  try {
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) throw new Error("Organisasi industri tidak ditemukan");

    const rawInput = formData.get("qc");
    if (typeof rawInput !== "string")
      throw new Error("Data QC tidak ditemukan");
    const parsedInput = qcSubmissionSchema.parse(JSON.parse(rawInput));

    for (const entry of formData.getAll("evidence")) {
      if (!(entry instanceof File) || entry.size === 0) continue;
      if (!["image/jpeg", "image/png", "image/webp"].includes(entry.type)) {
        throw new Error("Bukti QC harus berupa gambar JPG, PNG, atau WebP");
      }
      const url = await storageProvider.uploadFile(
        Buffer.from(await entry.arrayBuffer()),
        entry.name,
        entry.type
      );
      uploadedUrls.push(url);
    }

    const qc = qcInputSchema.parse({
      ...parsedInput,
      evidenceUrls: uploadedUrls,
    });
    const result = await saveQualityControl({
      orderId: String(formData.get("orderId") ?? ""),
      industryOrgId,
      actorId: session.user.id,
      qc,
    });
    qcSaved = true;
    let warning: string | undefined;
    try {
      await calculateAndSaveReadiness(result.supplierOrgId);
    } catch (error) {
      console.error("QC saved but readiness recalculation failed", error);
      warning = "QC tersimpan, tetapi pembaruan skor Readiness gagal.";
    }
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${String(formData.get("orderId") ?? "")}`);
    revalidatePath("/umkm/order");
    return {
      success: true as const,
      warning,
      result: result.record.result,
      release: result.release
        ? {
            grossAmount: result.release.grossAmount.toString(),
            commission: result.release.commission.toString(),
            payout: result.release.payout.toString(),
          }
        : null,
    };
  } catch (error) {
    if (!qcSaved) {
      await Promise.all(
        uploadedUrls.map((url) => storageProvider.deleteFile(url))
      );
    }
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal menyimpan hasil QC.",
    };
  }
}

export async function cancelOrderAction(orderId: string) {
  const session = await auth();
  if (!session?.user) {
    return { success: false as const, error: "Silakan masuk terlebih dahulu." };
  }
  try {
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) throw new Error("Organisasi industri tidak ditemukan");
    const settlement = await cancelOrderBeforeMaterial({
      orderId,
      industryOrgId,
      actorId: session.user.id,
    });
    let warning: string | undefined;
    try {
      await refreshBuyerReputation(settlement.buyerOrgId);
    } catch (error) {
      console.error(
        "Buyer cancellation saved but reputation refresh failed",
        error
      );
      warning =
        "Pembatalan tersimpan, tetapi metrik reputasi pembeli gagal diperbarui.";
    }
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
    return { success: true as const, settlement, warning };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal membatalkan order.",
    };
  }
}
