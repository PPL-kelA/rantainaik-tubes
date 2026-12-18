import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { listUmkmSampleRequests } from "@/modules/quotations/evaluation-repo";
import { UmkmSampleClient, UmkmSampleItem } from "./UmkmSampleClient";

export const dynamic = "force-dynamic";

export default async function UmkmSamplePage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/umkm/sampel");
  try {
    requireRole(session.user.role, ["UMKM"]);
  } catch {
    redirect("/?error=unauthorized");
  }
  if (!session.user.organizationId) redirect("/?error=organization-missing");

  const rows = await listUmkmSampleRequests(session.user.organizationId);
  const samples: UmkmSampleItem[] = rows.map((row) => ({
    id: row.id,
    rfqNumber: row.rfq.rfqNumber,
    rfqTitle: row.rfq.title,
    lotName: row.rfqLot?.name ?? null,
    status: row.status,
    trackingNumber: row.trackingNumber,
    deadline: row.deadline?.toISOString() ?? null,
  }));

  return <UmkmSampleClient samples={samples} />;
}
