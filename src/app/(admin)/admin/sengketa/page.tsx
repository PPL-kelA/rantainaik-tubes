import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listAdminDisputes } from "@/modules/escrow/dispute-service";
import { listInactiveOrdersAwaitingAdmin } from "@/modules/orders/inactivity-repo";
import { AdminDisputeLiveClient } from "./AdminDisputeLiveClient";

export const dynamic = "force-dynamic";

export default async function AdminDisputePage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=/admin/sengketa");
  }

  try {
    requireRole(session.user.role, ["ADMIN"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const [disputes, inactiveOrders] = await Promise.all([
    listAdminDisputes(),
    listInactiveOrdersAwaitingAdmin(new Date()),
  ]);
  return (
    <AdminDisputeLiveClient
      disputes={disputes.map((dispute) => ({
        id: dispute.id,
        orderNumber: dispute.order.orderNumber,
        rfqNumber: dispute.order.rfq.rfqNumber,
        buyerName: dispute.order.rfq.industryOrg.name,
        supplierName: dispute.order.umkmOrg.name,
        reason: dispute.reason,
        demand: dispute.demand,
        status: dispute.status,
        frozenAmount: dispute.frozenAmount.toString(),
        currentBalance: dispute.order.escrowAccount?.balance.toString() ?? "0",
        responseDeadlineAt: dispute.responseDeadlineAt.toISOString(),
        evidence: dispute.evidence.map((entry) => ({
          id: entry.id,
          organizationId: entry.organizationId,
          fileUrl: entry.fileUrl,
          text: entry.text,
          createdAt: entry.createdAt.toISOString(),
        })),
      }))}
      inactiveOrders={inactiveOrders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        rfqNumber: order.rfq.rfqNumber,
        supplierName: order.umkmOrg.name,
        heldAmount: order.escrowAccount?.balance.toString() ?? "0",
      }))}
    />
  );
}
