"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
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

export async function cancelFailedLotAction(orderId: string) {
  try {
    const actor = await getIndustryActor();
    const result = await cancelFailedLot({ orderId, ...actor });
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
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
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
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
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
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
