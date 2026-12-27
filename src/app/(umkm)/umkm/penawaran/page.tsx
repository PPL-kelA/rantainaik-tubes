import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { getUserOrganization } from "@/modules/organizations/service";
import { listUmkmQuotations } from "@/modules/quotations/repo";
import { QuotationListClient } from "./QuotationListClient";

export const dynamic = "force-dynamic";

export interface SerializedQuotationItem {
  id: string;
  quotationNumber: string;
  rfqNumber: string;
  rfqTitle: string;
  allocationMode: string;
  industryName: string;
  industryCity: string;
  totalOfferedPrice: number;
  unitPrice: number;
  totalQuantity: number;
  leadTimeDays: number;
  status: "SUBMITTED" | "REVISION_REQUESTED" | "ACCEPTED" | "REJECTED";
  submittedAt: string;
  validUntil: string;
  lotSummary?: string | null;
  revisionNote?: string | null;
}

export default async function UmkmQuotationManagementPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=/umkm/penawaran");
  }

  try {
    requireRole(session.user.role, ["UMKM"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const organization = await getUserOrganization(session.user.id);
  if (!organization) {
    return (
      <div className="border border-[#E5E7EB] bg-white p-6">
        <p className="text-sm text-[#B91C1C]">
          Data organisasi konveksi tidak ditemukan untuk akun ini.
        </p>
      </div>
    );
  }

  const rows = await listUmkmQuotations(organization.id);

  const quotations: SerializedQuotationItem[] = rows.map((row) => {
    const totalQuantity = row.items.reduce(
      (sum, item) => sum + item.quantity,
      0
    );
    const totalOfferedPrice = Number(row.totalAmount);
    const status: SerializedQuotationItem["status"] =
      row.status === "ACCEPTED"
        ? "ACCEPTED"
        : row.status === "REVISION_REQUESTED"
          ? "REVISION_REQUESTED"
          : ["REJECTED", "WITHDRAWN", "EXPIRED"].includes(row.status)
            ? "REJECTED"
            : "SUBMITTED";
    const lotNames = row.lots
      .map(
        (lot) =>
          row.rfq.lots.find((rfqLot) => rfqLot.id === lot.rfqLotId)?.name ??
          lot.rfqLotId
      )
      .filter(Boolean);
    return {
      id: row.id,
      quotationNumber: `Q-${row.id.slice(-6).toUpperCase()}`,
      rfqNumber: row.rfq.rfqNumber,
      rfqTitle: row.rfq.title,
      allocationMode: row.rfq.allocationMode,
      industryName: row.rfq.industryOrg.name,
      industryCity: row.rfq.industryOrg.city,
      totalOfferedPrice,
      unitPrice:
        row.items.length > 0
          ? Number(row.items[0].unitPrice)
          : totalQuantity > 0
            ? Math.round(totalOfferedPrice / totalQuantity)
            : 0,
      totalQuantity,
      leadTimeDays: row.leadTimeDays,
      status,
      submittedAt: row.createdAt.toISOString(),
      validUntil: row.validUntil.toISOString(),
      lotSummary: lotNames.length > 0 ? lotNames.join(", ") : null,
      revisionNote: null,
    };
  });

  return (
    <QuotationListClient
      initialQuotations={quotations}
      organizationName={organization.name}
    />
  );
}
