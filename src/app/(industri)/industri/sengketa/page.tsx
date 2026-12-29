import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { requireRole } from "@/modules/auth/rules";
import { listIndustryOrders } from "@/modules/orders/repo";
import { listOrganizationDisputes } from "@/modules/escrow/dispute-service";
import { DisputePortal } from "@/components/domain/DisputePortal";

export const dynamic = "force-dynamic";

export default async function IndustriDisputePage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/industri/sengketa");
  try {
    requireRole(session.user.role, ["INDUSTRY"]);
  } catch {
    redirect("/?error=unauthorized");
  }
  const organizationId = session.user.organizationId;
  const [orders, disputes] = organizationId
    ? await Promise.all([
        listIndustryOrders(organizationId),
        listOrganizationDisputes(organizationId),
      ])
    : [[], []];

  return (
    <DisputePortal
      orders={orders
        .filter(
          (order) =>
            order.status !== "CANCELLED" &&
            order.status !== "FAILED" &&
            order.status !== "COMPLETED" &&
            order.escrowStatus !== "RELEASED" &&
            (order.escrowAccount?.balance ?? BigInt(0)) > BigInt(0)
        )
        .map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          title: order.rfq.title,
          heldBalance: order.escrowAccount?.balance.toString() ?? "0",
        }))}
      disputes={disputes.map((dispute) => ({
        id: dispute.id,
        orderNumber: dispute.order.orderNumber,
        reason: dispute.reason,
        demand: dispute.demand,
        status: dispute.status,
        frozenAmount: dispute.frozenAmount.toString(),
        responseDeadlineAt: dispute.responseDeadlineAt.toISOString(),
        evidence: dispute.evidence.map((entry) => ({
          id: entry.id,
          organizationId: entry.organizationId,
          fileUrl: entry.fileUrl,
          text: entry.text,
          createdAt: entry.createdAt.toISOString(),
        })),
      }))}
    />
  );
}
