import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listIndustryEvaluationQuotations } from "@/modules/quotations/evaluation-repo";
import { calculateEvaluationScore } from "@/modules/quotations/evaluation";
import { getQuotationTimingInfo } from "@/modules/quotations/rules";
import {
  QuotationEvaluationClient,
  type QuotationEvaluationItem,
} from "./QuotationEvaluationClient";

export const dynamic = "force-dynamic";

export default async function IndustriPenawaranPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/industri/penawaran");

  try {
    requireRole(session.user.role, ["INDUSTRY"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const orgId = session.user.organizationId || "";
  const rows = orgId ? await listIndustryEvaluationQuotations(orgId) : [];

  // Hitung harga satuan terendah per RFQ serta daftar lot yang masih OPEN
  const lowestPriceByRfq = new Map<string, number>();
  const openLotsByRfq: Record<
    string,
    Array<{
      id: string;
      rfqId: string;
      rfqNumber: string;
      rfqTitle: string;
      name: string;
      qtyTotal: number;
    }>
  > = {};
  for (const row of rows) {
    if (row.rfq.allocationMode === "LOT" && !openLotsByRfq[row.rfqId]) {
      openLotsByRfq[row.rfqId] = row.rfq.lots
        .filter((l) => l.status === "OPEN")
        .map((l) => ({
          id: l.id,
          rfqId: row.rfqId,
          rfqNumber: row.rfq.rfqNumber,
          rfqTitle: row.rfq.title,
          name: l.name,
          qtyTotal: l.qtyTotal,
        }));
    }
    const unitPrice = row.items[0] ? Number(row.items[0].unitPrice) : 0;
    if (unitPrice <= 0) continue;
    const prev = lowestPriceByRfq.get(row.rfqId);
    if (prev === undefined || unitPrice < prev) {
      lowestPriceByRfq.set(row.rfqId, unitPrice);
    }
  }

  const quotations: QuotationEvaluationItem[] = rows.map((row) => {
    const firstItem = row.items[0];
    const unitPrice = firstItem ? Number(firstItem.unitPrice) : 0;
    const lowestUnitPrice = lowestPriceByRfq.get(row.rfqId) ?? unitPrice;
    const latestReadiness = row.umkmOrg.readinessSnapshots[0];
    const readinessScore = latestReadiness?.totalScore ?? 50;
    const quantity = row.items.reduce((sum, item) => sum + item.quantity, 0);
    const { targetLeadTimeDays } = getQuotationTimingInfo(
      row.rfq.quotationDeadline,
      row.rfq.targetDeliveryDate
    );

    const terms =
      row.requestedTerms && typeof row.requestedTerms === "object"
        ? (row.requestedTerms as Record<string, unknown>)
        : null;

    const evaluationScore = calculateEvaluationScore({
      unitPrice,
      lowestUnitPrice,
      compliancePercent: row.compliancePercent,
      leadTimeDays: row.leadTimeDays,
      targetLeadTimeDays,
      readinessScore,
      rating: 4,
    });

    const latestSample = row.sampleRequests.find(
      (s) => s.status !== "CANCELLED"
    );

    return {
      id: row.id,
      quotationNumber: `QUO-${row.id.slice(-8).toUpperCase()}`,
      rfqId: row.rfqId,
      rfqNumber: row.rfq.rfqNumber,
      rfqTitle: row.rfq.title,
      allocationMode: row.rfq.allocationMode,
      needSample: row.rfq.needSample,
      umkmOrg: {
        id: row.umkmOrgId,
        name: row.umkmOrg.name,
        city: row.umkmOrg.city,
        province: row.umkmOrg.province,
        readinessScore,
        readinessTier: latestReadiness?.tier ?? "Belum memiliki snapshot",
        isVerified: row.umkmOrg.verificationStatus === "VERIFIED",
      },
      unitPrice,
      totalPrice: Number(row.totalAmount),
      offeredQuantity: quantity,
      leadTimeDays: row.leadTimeDays,
      rfqTargetLeadTime: targetLeadTimeDays,
      compliancePercent: row.compliancePercent,
      evaluationScore,
      capacityCommitmentPercent: row.allocatedCapacity,
      status:
        row.status === "ACCEPTED"
          ? "ACCEPTED"
          : row.status === "REVISION_REQUESTED"
            ? "REVISION_REQUESTED"
            : row.status === "REJECTED" ||
                row.status === "WITHDRAWN" ||
                row.status === "EXPIRED"
              ? "REJECTED"
              : "SUBMITTED",
      rawStatus: row.status,
      revisionNote:
        typeof terms?.revisionNote === "string" ? terms.revisionNote : null,
      hasRevisionRoundUsed: Boolean(
        terms?.revisionRequestedAt || row.version > 1
      ),
      sampleOffered: row.sampleRequests.length > 0,
      sampleStatus: latestSample?.status ?? null,
      shortlisted: row.shortlists.length > 0,
      orderId: row.orders[0]?.id ?? null,
      orderNumber: row.orders[0]?.orderNumber ?? null,
      lots: row.lots.map((ql) => {
        const rfqLot = row.rfq.lots.find((l) => l.id === ql.rfqLotId);
        const lotSample = row.sampleRequests.find(
          (s) => s.rfqLotId === ql.rfqLotId && s.status !== "CANCELLED"
        );
        return {
          rfqLotId: ql.rfqLotId,
          lotName: rfqLot?.name ?? ql.rfqLotId,
          qtyTotal: rfqLot?.qtyTotal ?? 0,
          unitPrice: Number(ql.unitPrice),
          status: ql.status,
          sampleStatus: lotSample?.status ?? null,
        };
      }),
      submittedAt: row.createdAt.toISOString(),
    };
  });

  return (
    <QuotationEvaluationClient
      quotations={quotations}
      openLotsByRfq={openLotsByRfq}
      companyName={session.user.organizationName || "Perusahaan Industri"}
    />
  );
}
