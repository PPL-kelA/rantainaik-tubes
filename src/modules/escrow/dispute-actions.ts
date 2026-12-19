"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { storageProvider } from "@/lib/storage";
import { requireRole } from "@/modules/auth/rules";
import {
  addDisputeEvidence,
  decideDispute,
  openDispute,
} from "./dispute-service";
import { calculateAndSaveReadiness } from "@/modules/readiness/service";
import { refreshBuyerReputation } from "@/modules/organizations/buyer-reputation";

function parseOptionalMoney(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  if (!/^\d+$/.test(value))
    throw new Error("Nominal harus berupa bilangan bulat");
  return BigInt(value);
}

export async function openDisputeAction(formData: FormData) {
  const session = await auth();
  if (!session?.user)
    return { success: false as const, error: "Silakan masuk terlebih dahulu." };
  try {
    requireRole(session.user.role, ["INDUSTRY", "UMKM"]);
    const organizationId = session.user.organizationId;
    if (!organizationId) throw new Error("Organisasi pengguna tidak ditemukan");
    const dispute = await openDispute({
      orderId: String(formData.get("orderId") ?? ""),
      organizationId,
      reason: String(formData.get("reason") ?? ""),
      demand: String(formData.get("demand") ?? ""),
      description: String(formData.get("description") ?? ""),
      demandAmount: parseOptionalMoney(formData.get("demandAmount")),
    });
    revalidatePath("/industri/order");
    revalidatePath("/umkm/order");
    return { success: true as const, disputeId: dispute.id };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal membuka sengketa.",
    };
  }
}

export async function addDisputeEvidenceAction(formData: FormData) {
  const session = await auth();
  if (!session?.user)
    return { success: false as const, error: "Silakan masuk terlebih dahulu." };
  const uploaded: string[] = [];
  try {
    requireRole(session.user.role, ["INDUSTRY", "UMKM"]);
    const organizationId = session.user.organizationId;
    if (!organizationId) throw new Error("Organisasi pengguna tidak ditemukan");
    const file = formData.get("evidence");
    let fileUrl: string | undefined;
    if (file instanceof File && file.size > 0) {
      fileUrl = await storageProvider.uploadFile(
        Buffer.from(await file.arrayBuffer()),
        file.name,
        file.type
      );
      uploaded.push(fileUrl);
    }
    const evidence = await addDisputeEvidence({
      disputeId: String(formData.get("disputeId") ?? ""),
      organizationId,
      fileUrl,
      text: String(formData.get("text") ?? ""),
    });
    revalidatePath("/industri/sengketa");
    revalidatePath("/umkm/sengketa");
    revalidatePath("/admin/sengketa");
    return { success: true as const, evidenceId: evidence.id };
  } catch (error) {
    await Promise.all(uploaded.map((url) => storageProvider.deleteFile(url)));
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mengirim bukti sengketa.",
    };
  }
}

export async function decideDisputeAction(formData: FormData) {
  const session = await auth();
  if (!session?.user)
    return { success: false as const, error: "Silakan masuk terlebih dahulu." };
  try {
    requireRole(session.user.role, ["ADMIN"]);
    const decision = String(formData.get("decision") ?? "");
    if (
      decision !== "RELEASE_FULL" &&
      decision !== "REFUND_FULL" &&
      decision !== "SPLIT" &&
      decision !== "REWORK_FIRST"
    ) {
      throw new Error("Keputusan sengketa tidak valid");
    }
    const result = await decideDispute({
      disputeId: String(formData.get("disputeId") ?? ""),
      actorId: session.user.id,
      actorRole: session.user.role,
      decision,
      decisionReason: String(formData.get("decisionReason") ?? ""),
      splitReleaseGross: parseOptionalMoney(formData.get("splitReleaseGross")),
      splitRefundAmount: parseOptionalMoney(formData.get("splitRefundAmount")),
      reworkDueAt: formData.get("reworkDueAt")
        ? new Date(String(formData.get("reworkDueAt")))
        : undefined,
    });
    let warning: string | undefined;
    try {
      await calculateAndSaveReadiness(result.supplierOrgId);
    } catch (error) {
      console.error(
        "Dispute decision saved but readiness recalculation failed",
        error
      );
      warning = "Keputusan tersimpan, tetapi pembaruan skor Readiness gagal.";
    }
    try {
      await refreshBuyerReputation(result.buyerOrgId);
    } catch (error) {
      console.error(
        "Dispute decision saved but buyer reputation refresh failed",
        error
      );
      warning = [warning, "Metrik reputasi pembeli gagal diperbarui."]
        .filter(Boolean)
        .join(" ");
    }
    revalidatePath("/admin/sengketa");
    revalidatePath("/industri/order");
    revalidatePath("/umkm/order");
    return {
      success: true as const,
      warning,
      releasedAmount: result.releasedAmount.toString(),
      refundedAmount: result.refundedAmount.toString(),
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal memutus sengketa.",
    };
  }
}
