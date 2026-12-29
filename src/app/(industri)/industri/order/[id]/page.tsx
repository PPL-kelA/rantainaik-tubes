import { auth } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { requireRole } from "@/modules/auth/rules";
import { getIndustryOrder } from "@/modules/orders/repo";
import { loadPlatformConfig } from "@/modules/admin/service";
import { getBackupLots } from "@/modules/orders/lot-qc-service";
import { listReviewsByOrderIds } from "@/modules/reviews/repo";
import { OrderQcClient } from "./OrderQcClient";

export const dynamic = "force-dynamic";

export default async function IndustriOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/industri/order");
  try {
    requireRole(session.user.role, ["INDUSTRY"]);
  } catch {
    redirect("/?error=unauthorized");
  }
  const organizationId = session.user.organizationId;
  if (!organizationId) notFound();

  const { id } = await params;
  const [order, config, orderReviews] = await Promise.all([
    getIndustryOrder(id, organizationId),
    loadPlatformConfig(),
    listReviewsByOrderIds([id]),
  ]);
  if (!order) notFound();
  const backupLots = order.rfqLot ? await getBackupLots(order.rfqLot.id) : [];

  const lotSizes = order.rfqLot?.sizes.map((item) => item.size) ?? [];
  const rfqSizes = order.rfq.items.flatMap((item) =>
    item.sizes.map((size) => size.size)
  );
  const orderedBySize: Record<string, number> = {};
  if (order.rfqLot) {
    for (const s of order.rfqLot.sizes) {
      orderedBySize[s.size] = (orderedBySize[s.size] ?? 0) + s.quantity;
    }
  } else {
    for (const item of order.rfq.items) {
      for (const s of item.sizes) {
        orderedBySize[s.size] = (orderedBySize[s.size] ?? 0) + s.quantity;
      }
    }
  }
  const groupOrders =
    order.rfq.orderGroups[0]?.orders.map((subOrder) => ({
      id: subOrder.id,
      orderNumber: subOrder.orderNumber,
      lotName: subOrder.rfqLot?.name ?? "TUNGGAL",
      supplierName: subOrder.umkmOrg.name,
      status: subOrder.status,
      escrowStatus: subOrder.escrowStatus,
      balance: subOrder.escrowAccount?.balance.toString() ?? "0",
      qcResult: subOrder.qcRecords[0]?.result ?? null,
    })) ?? [];

  return (
    <OrderQcClient
      order={{
        id: order.id,
        orderNumber: order.orderNumber,
        rfqId: order.rfqId,
        rfqNumber: order.rfq.rfqNumber,
        title: order.rfq.title,
        supplierName: order.umkmOrg.name,
        status: order.status,
        escrowStatus: order.escrowStatus,
        totalAmount: order.totalAmount.toString(),
        escrowBalance: order.escrowAccount?.balance.toString() ?? "0",
        targetDeliveryAt: order.targetDeliveryAt.toISOString(),
        receivedAt: order.receivedAt?.toISOString() ?? null,
        reworkDueAt: order.reworkDueAt?.toISOString() ?? null,
        onTimeDelivery: order.onTimeDelivery,
        rejectRate: order.rejectRate,
        milestones: order.milestones.map((milestone) => ({
          id: milestone.id,
          stage: milestone.stage,
          status: milestone.status,
          evidenceUrl: milestone.evidenceUrl,
          evidenceNote: milestone.evidenceNote,
          completedAt: milestone.completedAt?.toISOString() ?? null,
        })),
        qcRecords: order.qcRecords.map((record) => ({
          id: record.id,
          result: record.result,
          isReinspection: record.isReinspection,
          note: record.note,
          acceptedBySize: record.acceptedBySize as Record<string, number>,
          rejectedBySize: record.rejectedBySize as Record<string, number>,
          evidenceUrls: record.evidenceUrls,
          createdAt: record.createdAt.toISOString(),
          defects: record.defects.map((defect) => ({
            size: defect.size,
            type: defect.type,
            quantity: defect.quantity,
          })),
        })),
        sizeNames: [...new Set([...lotSizes, ...rfqSizes])],
        orderedBySize,
        groupOrders,
        isLot: order.orderGroupId !== null,
        backupLots,
        activeDisputeId: order.disputes[0]?.id ?? null,
        cancellationFeePercent: config.params.cancellationFeePercent,
        commissionPercent: config.params.commissionPercent,
        stage1Percent: (() => {
          const raw =
            order.rfq.releaseTerms &&
            typeof order.rfq.releaseTerms === "object"
              ? (order.rfq.releaseTerms as Record<string, unknown>)
                  .stage1Percent
              : undefined;
          const n = Number(raw);
          return Number.isInteger(n) && n >= 10 && n <= 70 ? n : 30;
        })(),
        reviews: orderReviews.map((rev) => ({
          id: rev.id,
          reviewerRole: rev.reviewerRole,
          reviewerName: rev.reviewerOrg.name,
          rating: rev.rating,
          comment: rev.comment,
          createdAt: rev.createdAt.toISOString(),
        })),
      }}
    />
  );
}
