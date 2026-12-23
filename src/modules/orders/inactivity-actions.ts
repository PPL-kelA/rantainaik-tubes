"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { failInactiveOrderInDb } from "./inactivity-repo";
import { calculateAndSaveReadiness } from "@/modules/readiness/service";

export async function failInactiveOrderAction(orderId: string) {
  const session = await auth();
  if (!session?.user)
    return { success: false, error: "Silakan masuk terlebih dahulu." };
  try {
    requireRole(session.user.role, ["ADMIN"]);
    const result = await failInactiveOrderInDb({
      orderId,
      adminUserId: session.user.id,
      now: new Date(),
    });
    let warning: string | undefined;
    try {
      await calculateAndSaveReadiness(result.supplierOrgId);
    } catch (error) {
      console.error(
        "Inactive order failed but readiness recalculation failed",
        error
      );
      warning =
        "Order ditetapkan FAILED, tetapi pembaruan skor Readiness gagal.";
    }
    revalidatePath("/admin/sengketa");
    revalidatePath("/industri/order");
    revalidatePath("/umkm/order");
    return {
      success: true,
      warning,
      refundedAmount: result.refundedAmount.toString(),
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menetapkan order menjadi FAILED.",
    };
  }
}
