"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { calculateAndSaveReadiness } from "@/modules/readiness/service";
import {
  acceptPartialLot,
  activateBackupLot,
  cancelFailedLot,
} from "./lot-qc-service";

async function getIndustryActor() {
  const session = await auth();
  if (!session?.user) throw new Error("Silakan masuk terlebih dahulu");
  requireRole(session.user.role, ["INDUSTRY"]);
  const industryOrgId = session.user.organizationId;
  if (!industryOrgId) throw new Error("Organisasi industri tidak ditemukan");
  return { actorId: session.user.id, industryOrgId };
}

async function safelyRecalculateReadiness(supplierOrgId: string) {
  try {
    await calculateAndSaveReadiness(supplierOrgId);
  } catch (error) {
    console.error("Lot action saved but readiness recalculation failed", error);
  }
}

export async function cancelFailedLotAction(orderId: string) {
  try {
    const actor = await getIndustryActor();
    const result = await cancelFailedLot({ orderId, ...actor });
    await safelyRecalculateReadiness(result.supplierOrgId);
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
    revalidatePath("/umkm/readiness");
    return {
      success: true as const,
      refundAmount: result.refundAmount.toString(),
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal membatalkan lot.",
    };
  }
}

export async function acceptPartialLotAction(orderId: string) {
  try {
    const actor = await getIndustryActor();
    const result = await acceptPartialLot({ orderId, ...actor });
    await safelyRecalculateReadiness(result.supplierOrgId);
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
    revalidatePath("/umkm/readiness");
    return {
      success: true as const,
      payout: result.payout.toString(),
      refundAmount: result.refundAmount.toString(),
    };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menerima jumlah parsial.",
    };
  }
}

export async function activateBackupLotAction(
  orderId: string,
  backupQuotationLotId: string
) {
  try {
    const actor = await getIndustryActor();
    const result = await activateBackupLot({
      orderId,
      backupQuotationLotId,
      ...actor,
    });
    await safelyRecalculateReadiness(result.failedSupplierOrgId);
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
    revalidatePath("/umkm/readiness");
    return {
      success: true as const,
      replacementOrderId: result.replacementOrderId,
    };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal mengaktifkan cadangan.",
    };
  }
}
