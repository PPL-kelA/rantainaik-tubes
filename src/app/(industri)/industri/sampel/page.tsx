import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { listIndustrySampleRequests } from "@/modules/quotations/evaluation-repo";
import { SampleReviewClient, IndustrySampleItem } from "./SampleReviewClient";

export const dynamic = "force-dynamic";

export default async function IndustriSamplePage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/industri/sampel");
  try {
    requireRole(session.user.role, ["INDUSTRY"]);
  } catch {
    redirect("/?error=unauthorized");
  }
  if (!session.user.organizationId) redirect("/?error=organization-missing");

  const rows = await listIndustrySampleRequests(session.user.organizationId);
  const samples: IndustrySampleItem[] = rows.map((row) => ({
    id: row.id,
    rfqNumber: row.rfq.rfqNumber,
    rfqTitle: row.rfq.title,
    lotName: row.rfqLot?.name ?? null,
    umkmName: row.quotation.umkmOrg.name,
    status: row.status,
    trackingNumber: row.trackingNumber,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    decisionNote: row.decisionNote,
  }));

  return <SampleReviewClient samples={samples} />;
}
