import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listIndustryOrders } from "@/modules/orders/repo";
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
  const dbOrders = orgId ? await listIndustryOrders(orgId) : [];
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
      stage1Amount: 0,
      stage2Amount: total,
      platformCommission: 0,
      escrowStatus: order.escrowStatus as OrderEscrowItem["escrowStatus"],
      orderStatus: status,
      milestones: {
        stage1Name: "Bahan Baku Tiba & Dikonfirmasi",
        stage1Done: first?.status === "RELEASED" || Boolean(first?.completedAt),
        stage1Date: first?.completedAt?.toISOString() ?? null,
        stage2Name: "Lolos QC & Pengiriman Selesai",
        stage2Done: last?.status === "RELEASED" || Boolean(last?.completedAt),
        stage2Date: last?.completedAt?.toISOString() ?? null,
      },
      quantityPcs: 0,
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
