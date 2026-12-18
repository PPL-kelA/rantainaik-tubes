import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listIndustryEvaluationQuotations } from "@/modules/quotations/evaluation-repo";
import {
  QuotationEvaluationClient,
  QuotationEvaluationItem,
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
  const quotations: QuotationEvaluationItem[] = rows.map((row) => {
    const firstItem = row.items[0];
    const latestReadiness = row.umkmOrg.readinessSnapshots[0];
    const quantity = row.items.reduce((sum, item) => sum + item.quantity, 0);
    return {
      id: row.id,
      quotationNumber: `QUO-${row.id.slice(-8).toUpperCase()}`,
      rfqId: row.rfqId,
      rfqNumber: row.rfq.rfqNumber,
      rfqTitle: row.rfq.title,
      allocationMode: row.rfq.allocationMode,
      umkmOrg: {
        id: row.umkmOrgId,
        name: row.umkmOrg.name,
        city: row.umkmOrg.city,
        province: row.umkmOrg.province,
        readinessScore: latestReadiness?.totalScore ?? 50,
        readinessTier: latestReadiness?.tier ?? "Belum memiliki snapshot",
        isVerified: row.umkmOrg.verificationStatus === "VERIFIED",
      },
      unitPrice: firstItem ? Number(firstItem.unitPrice) : 0,
      totalPrice: Number(row.totalAmount),
      offeredQuantity: quantity,
      leadTimeDays: row.leadTimeDays,
      rfqTargetLeadTime: 30,
      capacityCommitmentPercent: row.allocatedCapacity,
      status:
        row.status === "SUBMITTED"
          ? "SUBMITTED"
          : row.status === "ACCEPTED"
            ? "ACCEPTED"
            : row.status === "REJECTED" ||
                row.status === "WITHDRAWN" ||
                row.status === "EXPIRED"
              ? "REJECTED"
              : "REVISION_REQUESTED",
      revisionNote: null,
      sampleOffered: row.sampleRequests.length > 0,
      shortlisted: row.shortlists.length > 0,
      submittedAt: row.createdAt.toISOString(),
    };
  });

  return (
    <QuotationEvaluationClient
      quotations={quotations}
      companyName={session.user.organizationName || "Perusahaan Industri"}
    />
  );
}
