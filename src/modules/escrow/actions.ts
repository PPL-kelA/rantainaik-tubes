"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { db } from "@/lib/db";
import { requireRole } from "@/modules/auth/rules";
import { audit } from "@/modules/audit/service";
import { fundEscrow, releaseStageOne, savePayoutAccount } from "./service";

export async function fundEscrowAction(orderId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) {
      return {
        success: false as const,
        error: "Organisasi industri tidak ditemukan.",
      };
    }

    const order = await db.order.findFirst({
      where: { id: orderId, rfq: { industryOrgId } },
      select: { id: true },
    });
    if (!order) {
      return {
        success: false as const,
        error: "Order tidak ditemukan atau bukan milik industri ini.",
      };
    }

    await fundEscrow(orderId, session.user.id);

    revalidatePath("/industri");
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
    revalidatePath("/umkm/order");
    revalidatePath("/admin/ledger");

    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal mendanai escrow."),
    };
  }
}

export async function releaseStageOneAction(orderId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) {
      return {
        success: false as const,
        error: "Organisasi industri tidak ditemukan.",
      };
    }

    const order = await db.order.findFirst({
      where: { id: orderId, rfq: { industryOrgId } },
      select: { id: true },
    });
    if (!order) {
      return {
        success: false as const,
        error: "Order tidak ditemukan atau bukan milik industri ini.",
      };
    }

    const result = await releaseStageOne(orderId, session.user.id);

    revalidatePath("/industri");
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${orderId}`);
    revalidatePath("/umkm/order");
    revalidatePath("/admin/ledger");

    return {
      success: true as const,
      stage1Percent: result.stage1Percent,
      grossAmount: result.grossAmount.toString(),
      commission: result.commission.toString(),
      payout: result.payout.toString(),
      remainingBalance: result.remainingBalance.toString(),
    };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal merilis dana tahap 1."),
    };
  }
}

export async function savePayoutAccountAction(rawInput: {
  bank: string;
  accountNumber: string;
  ownerName: string;
}) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["UMKM"]);
    const orgId = session.user.organizationId;
    if (!orgId) {
      return {
        success: false as const,
        error: "Organisasi UMKM tidak ditemukan.",
      };
    }

    await savePayoutAccount(orgId, rawInput);
    revalidatePath("/umkm/order");
    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal menyimpan rekening pencairan."),
    };
  }
}

export async function updateUmkmMilestoneAction(input: {
  milestoneId: string;
  milestoneStatus?: "IN_PRODUCTION" | "QC";
  evidenceUrl?: string;
  evidenceNote?: string;
}) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["UMKM"]);
    const orgId = session.user.organizationId;
    if (!orgId) {
      return {
        success: false as const,
        error: "Organisasi UMKM tidak ditemukan.",
      };
    }

    const milestone = await db.orderMilestone.findFirst({
      where: { id: input.milestoneId, order: { umkmOrgId: orgId } },
      include: {
        order: { select: { id: true, status: true, escrowStatus: true } },
      },
    });
    if (!milestone) {
      return {
        success: false as const,
        error: "Milestone tidak ditemukan atau bukan milik organisasi Anda.",
      };
    }
    if (milestone.order.escrowStatus === "AWAITING_FUNDING") {
      return {
        success: false as const,
        error: "Order belum didanai oleh pembeli industri.",
      };
    }
    if (milestone.status === "RELEASED") {
      return {
        success: false as const,
        error: "Milestone ini sudah selesai dan dirilis.",
      };
    }
    if (
      milestone.stage === "RETUR_DARI_INDUSTRI" ||
      milestone.stage === "RETUR_PERBAIKAN"
    ) {
      return {
        success: false as const,
        error:
          "Milestone retur barang reject diperbarui oleh pembeli Industri.",
      };
    }

    // Tahap produksi 2–5 terkunci sampai Industri konfirmasi bahan tiba & merilis dana tahap 1
    const isStage1Released =
      milestone.order.escrowStatus === "PARTIALLY_RELEASED" ||
      milestone.order.escrowStatus === "RELEASED";
    if (
      milestone.stage !== "BAHAN_TIBA" &&
      ["START_CUTTING", "START_SEWING", "QC_INTERNAL", "SIAP_KIRIM"].includes(
        milestone.stage
      ) &&
      !isStage1Released
    ) {
      return {
        success: false as const,
        error:
          "Menunggu Industri mengonfirmasi bahan tiba dan merilis dana tahap 1 sebelum melanjutkan tahap produksi ini.",
      };
    }

    const nextStatus =
      input.milestoneStatus === "IN_PRODUCTION"
        ? "IN_PRODUCTION"
        : input.milestoneStatus === "QC"
          ? "QC"
          : milestone.stage === "BAHAN_TIBA"
            ? "QC"
            : "IN_PRODUCTION";

    await db.orderMilestone.update({
      where: { id: milestone.id },
      data: {
        status: nextStatus,
        evidenceUrl: input.evidenceUrl?.trim() || null,
        evidenceNote: input.evidenceNote?.trim() || null,
        completedAt: new Date(),
      },
    });

    // Jika bukan milestone BAHAN_TIBA, maju status produksi order bila masih MATERIAL_READY
    if (
      milestone.stage !== "BAHAN_TIBA" &&
      milestone.order.status === "MATERIAL_READY"
    ) {
      await db.order.update({
        where: { id: milestone.order.id },
        data: { status: "IN_PRODUCTION" },
      });
    }

    await audit({
      entity: "MILESTONE",
      entityId: milestone.id,
      action: "MILESTONE_PROGRESS_REPORTED",
      actorId: session.user.id,
      details: {
        orderId: milestone.order.id,
        stage: milestone.stage,
        hasEvidenceUrl: Boolean(input.evidenceUrl?.trim()),
      },
    });

    revalidatePath("/umkm/order");
    revalidatePath(`/industri/order/${milestone.order.id}`);
    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal memperbarui milestone."),
    };
  }
}

export async function markOrderShippedAction(input: {
  orderId: string;
  shippingNote?: string;
}) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["UMKM"]);
    const orgId = session.user.organizationId;
    if (!orgId) {
      return {
        success: false as const,
        error: "Organisasi UMKM tidak ditemukan.",
      };
    }

    const order = await db.order.findFirst({
      where: { id: input.orderId, umkmOrgId: orgId },
      include: { milestones: { orderBy: { sequence: "asc" } } },
    });
    if (!order) {
      return {
        success: false as const,
        error: "Order tidak ditemukan atau bukan milik organisasi Anda.",
      };
    }
    if (
      !["MATERIAL_READY", "IN_PRODUCTION", "READY_TO_SHIP", "REWORK"].includes(
        order.status
      )
    ) {
      return {
        success: false as const,
        error: `Order berstatus ${order.status} belum dapat ditandai dikirim.`,
      };
    }

    const isReworkShipment = order.status === "REWORK";
    const shippingText = input.shippingNote?.trim()
      ? `Sudah terkirim · No. Resi: ${input.shippingNote.trim()}`
      : "Sudah terkirim (kurir internal / tanpa no. resi)";

    await db.$transaction(async (tx) => {
      if (!isReworkShipment) {
        await tx.order.update({
          where: { id: order.id },
          data: { status: "SHIPPED" },
        });
      }
      const targetStage = isReworkShipment ? "KIRIM_PERBAIKAN" : "SIAP_KIRIM";
      const shipMilestone = order.milestones.find(
        (m) => m.stage === targetStage
      );
      if (shipMilestone) {
        await tx.orderMilestone.update({
          where: { id: shipMilestone.id },
          data: {
            status: "QC",
            evidenceNote: shippingText,
            completedAt: new Date(),
          },
        });
      }
    });

    await audit({
      entity: "ORDER",
      entityId: order.id,
      action: "ORDER_SHIPPED",
      actorId: session.user.id,
      details: { shippingNote: input.shippingNote?.trim() || null },
    });

    revalidatePath("/umkm/order");
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${order.id}`);
    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal menandai pesanan dikirim."),
    };
  }
}

export async function updateIndustryMilestoneAction(input: {
  milestoneId: string;
  milestoneStatus: "IN_PRODUCTION" | "QC";
  evidenceUrl?: string;
  evidenceNote?: string;
}) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) {
      return {
        success: false as const,
        error: "Organisasi industri tidak ditemukan.",
      };
    }

    const milestone = await db.orderMilestone.findFirst({
      where: {
        id: input.milestoneId,
        order: { rfq: { industryOrgId } },
      },
      include: { order: { select: { id: true } } },
    });
    if (!milestone) {
      return {
        success: false as const,
        error: "Milestone tidak ditemukan atau bukan milik industri Anda.",
      };
    }
    if (
      milestone.stage !== "RETUR_DARI_INDUSTRI" &&
      milestone.stage !== "RETUR_PERBAIKAN"
    ) {
      return {
        success: false as const,
        error: "Milestone ini diperbarui oleh mitra UMKM.",
      };
    }

    await db.orderMilestone.update({
      where: { id: milestone.id },
      data: {
        status: input.milestoneStatus,
        evidenceUrl: input.evidenceUrl?.trim() || null,
        evidenceNote: input.evidenceNote?.trim() || null,
        completedAt: new Date(),
      },
    });

    await audit({
      entity: "MILESTONE",
      entityId: milestone.id,
      action: "INDUSTRY_RETURN_PROGRESS_UPDATED",
      actorId: session.user.id,
      details: {
        orderId: milestone.order.id,
        stage: milestone.stage,
        status: input.milestoneStatus,
        note: input.evidenceNote?.trim() || null,
      },
    });

    revalidatePath(`/industri/order/${milestone.order.id}`);
    revalidatePath("/umkm/order");
    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal memperbarui progres retur."),
    };
  }
}

export async function resetUmkmMilestoneAction(milestoneId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["UMKM"]);
    const orgId = session.user.organizationId;
    if (!orgId) {
      return {
        success: false as const,
        error: "Organisasi UMKM tidak ditemukan.",
      };
    }

    const milestone = await db.orderMilestone.findFirst({
      where: { id: milestoneId, order: { umkmOrgId: orgId } },
      include: { order: { select: { id: true, status: true } } },
    });
    if (!milestone) {
      return {
        success: false as const,
        error: "Milestone tidak ditemukan atau bukan milik organisasi Anda.",
      };
    }
    if (milestone.status === "RELEASED") {
      return {
        success: false as const,
        error: "Milestone yang dananya sudah dirilis tidak dapat dibatalkan.",
      };
    }
    if (
      milestone.stage === "RETUR_DARI_INDUSTRI" ||
      milestone.stage === "RETUR_PERBAIKAN"
    ) {
      return {
        success: false as const,
        error: "Milestone retur barang reject dikelola oleh pembeli Industri.",
      };
    }

    await db.$transaction(async (tx) => {
      await tx.orderMilestone.update({
        where: { id: milestone.id },
        data: {
          status: "PENDING",
          evidenceUrl: null,
          evidenceNote: null,
          completedAt: null,
        },
      });
      if (
        milestone.stage === "SIAP_KIRIM" &&
        milestone.order.status === "SHIPPED"
      ) {
        await tx.order.update({
          where: { id: milestone.order.id },
          data: { status: "IN_PRODUCTION" },
        });
      }
    });

    await audit({
      entity: "MILESTONE",
      entityId: milestone.id,
      action: "MILESTONE_PROGRESS_RESET",
      actorId: session.user.id,
      details: { orderId: milestone.order.id, stage: milestone.stage },
    });

    revalidatePath("/umkm/order");
    revalidatePath("/industri/order");
    revalidatePath(`/industri/order/${milestone.order.id}`);
    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal membatalkan progres milestone."),
    };
  }
}

export async function resetIndustryMilestoneAction(milestoneId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["INDUSTRY"]);
    const industryOrgId = session.user.organizationId;
    if (!industryOrgId) {
      return {
        success: false as const,
        error: "Organisasi industri tidak ditemukan.",
      };
    }

    const milestone = await db.orderMilestone.findFirst({
      where: { id: milestoneId, order: { rfq: { industryOrgId } } },
      include: { order: { select: { id: true } } },
    });
    if (!milestone) {
      return {
        success: false as const,
        error: "Milestone tidak ditemukan atau bukan milik industri Anda.",
      };
    }
    if (
      milestone.stage !== "RETUR_DARI_INDUSTRI" &&
      milestone.stage !== "RETUR_PERBAIKAN"
    ) {
      return {
        success: false as const,
        error:
          "Hanya milestone retur barang reject yang dapat direset Industri.",
      };
    }
    if (milestone.status === "RELEASED") {
      return {
        success: false as const,
        error: "Milestone yang sudah dirilis tidak dapat dibatalkan.",
      };
    }

    await db.orderMilestone.update({
      where: { id: milestone.id },
      data: {
        status: "PENDING",
        evidenceUrl: null,
        evidenceNote: null,
        completedAt: null,
      },
    });

    await audit({
      entity: "MILESTONE",
      entityId: milestone.id,
      action: "INDUSTRY_RETURN_PROGRESS_RESET",
      actorId: session.user.id,
      details: { orderId: milestone.order.id, stage: milestone.stage },
    });

    revalidatePath(`/industri/order/${milestone.order.id}`);
    revalidatePath("/umkm/order");
    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal membatalkan progres retur."),
    };
  }
}
