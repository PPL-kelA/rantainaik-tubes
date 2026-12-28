import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { listUmkmOrders } from "@/modules/orders/repo";
import { getPayoutAccount } from "@/modules/escrow/repo";
import { listReviewsByOrderIds } from "@/modules/reviews/repo";
import { redirect } from "next/navigation";
import { UmkmOrderClient } from "./UmkmOrderClient";

export const dynamic = "force-dynamic";

export default async function UmkmOrderPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/umkm/order");
  try {
    requireRole(session.user.role, ["UMKM"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const organizationId = session.user.organizationId;
  const [orders, payoutAccount] = organizationId
    ? await Promise.all([
        listUmkmOrders(organizationId),
        getPayoutAccount(organizationId),
      ])
    : [[], null];

  const reviews = await listReviewsByOrderIds(orders.map((o) => o.id));
  const reviewsByOrder = new Map<
    string,
    Array<{
      id: string;
      reviewerRole: "INDUSTRY" | "UMKM" | "ADMIN";
      reviewerName: string;
      rating: number;
      comment: string | null;
      createdAt: string;
    }>
  >();
  for (const rev of reviews) {
    const bucket = reviewsByOrder.get(rev.orderId) ?? [];
    bucket.push({
      id: rev.id,
      reviewerRole: rev.reviewerRole,
      reviewerName: rev.reviewerOrg.name,
      rating: rev.rating,
      comment: rev.comment,
      createdAt: rev.createdAt.toISOString(),
    });
    reviewsByOrder.set(rev.orderId, bucket);
  }

  const serializedOrders = orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    rfqNumber: order.rfq.rfqNumber,
    rfqTitle: order.rfq.title,
    buyerName: order.rfq.industryOrg?.name ?? "Pembeli Industri",
    status: order.status,
    escrowStatus: order.escrowStatus,
    totalAmount: order.totalAmount.toString(),
    escrowBalance: order.escrowAccount?.balance.toString() ?? "0",
    milestones: order.milestones.map((m) => ({
      id: m.id,
      stage: m.stage,
      status: m.status,
      evidenceUrl: m.evidenceUrl,
      evidenceNote: m.evidenceNote,
      completedAt: m.completedAt?.toISOString() ?? null,
    })),
    reviews: reviewsByOrder.get(order.id) ?? [],
  }));

  return (
    <UmkmOrderClient
      orders={serializedOrders}
      payoutAccount={
        payoutAccount
          ? {
              bank: payoutAccount.bank,
              accountNumber: payoutAccount.accountNumber,
              ownerName: payoutAccount.ownerName,
            }
          : null
      }
    />
  );
}
