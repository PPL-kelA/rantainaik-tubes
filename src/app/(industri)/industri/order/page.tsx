import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listIndustryOrders } from "@/modules/orders/repo";
import { getReleaseTermPercents } from "@/modules/orders/rules";
import { loadPlatformConfig } from "@/modules/admin/service";
import { OrderEscrowClient, OrderEscrowItem } from "./OrderEscrowClient";

export const dynamic = "force-dynamic";

export default async function IndustriOrderEscrowPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=/industri/order");
  }

  try {
    requireRole(session.user.role, ["INDUSTRY"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const orgId = session.user.organizationId || "";
  const [dbOrders, config] = await Promise.all([
    orgId ? listIndustryOrders(orgId) : Promise.resolve([]),
    loadPlatformConfig(),
  ]);
  const commissionPercent = config.params.commissionPercent;
  const orders: OrderEscrowItem[] = dbOrders.map((order) => {
    const first = order.milestones.find((item) => item.stage === "BAHAN_TIBA");
    const last = order.milestones.find((item) => item.stage === "SIAP_KIRIM");
    const status =
      order.status === "QC_PASSED" ||
      order.status === "QC_PASSED_WITH_NOTES" ||
      order.status === "REWORK"
        ? "IN_QC"
        : order.status === "COMPLETED"
          ? "COMPLETED"
          : order.status === "CANCELLED" || order.status === "FAILED"
            ? "DISPUTED"
            : order.status === "IN_PRODUCTION" ||
                order.status === "MATERIAL_READY" ||
                order.status === "READY_TO_SHIP" ||
                order.status === "SHIPPED" ||
                order.status === "RECEIVED"
              ? "IN_PRODUCTION"
              : "AWAITING_FUNDING";
    const total = Number(order.totalAmount);
    const { stage1Percent, stage2Percent } = getReleaseTermPercents(
      order.rfq.releaseTerms
    );
    const stage1Amount = Math.floor((total * stage1Percent) / 100);
    const stage2Amount = total - stage1Amount;
    const platformCommission = Math.floor((total * commissionPercent) / 100);
    const quantityPcs =
      order.rfqLot?.qtyTotal ??
      order.rfq.items.reduce((s, it) => s + (it.totalQuantity || 0), 0);
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      rfqId: order.rfqId,
      rfqNumber: order.rfq.rfqNumber,
      rfqTitle: order.rfq.title,
      umkmOrg: {
        id: order.umkmOrg.id,
        name: order.umkmOrg.name,
        city: order.umkmOrg.city,
        isVerified: order.umkmOrg.verificationStatus === "VERIFIED",
      },
      totalAmount: total,
      stage1Percent,
      stage2Percent,
      commissionPercent,
      stage1Amount,
      stage2Amount,
      platformCommission,
      escrowStatus: order.escrowStatus as OrderEscrowItem["escrowStatus"],
      orderStatus: status,
      milestones: {
        stage1Name: "Bahan Baku Tiba & Dikonfirmasi",
        stage1Done: first?.status === "RELEASED",
        stage1Date: first?.completedAt?.toISOString() ?? null,
        stage2Name: "Lolos QC & Pengiriman Selesai",
        stage2Done: order.status === "COMPLETED",
        stage2Date: last?.completedAt?.toISOString() ?? null,
      },
      quantityPcs,
      targetDeliveryDate: order.targetDeliveryAt.toISOString(),
      createdAt: order.createdAt.toISOString(),
    };
  });

  return (
    <OrderEscrowClient
      orders={orders}
      companyName={session.user.organizationName || "Perusahaan Industri"}
    />
  );
}
