import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { getUserOrganization } from "@/modules/organizations/service";
import { getUmkmFullProfile } from "@/modules/capabilities/service";
import { getReadinessDashboardData } from "@/modules/readiness/service";
import { listRfqs } from "@/modules/rfq/repo";
import { listCategoriesHierarchy } from "@/modules/admin/service";
import { computeRealMatchScore } from "@/modules/matching/service";
import { getQuotationTimingInfo } from "@/modules/quotations/rules";
import { getUmkmActiveCapacityCommitment } from "@/modules/quotations/repo";
import { RfqSearchClient } from "./RfqSearchClient";

export const dynamic = "force-dynamic";

export default async function UmkmRfqSearchPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=/umkm/rfq");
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

  // Ambil profil UMKM untuk pencocokan kapabilitas dan daftar RFQ publik terbuka
  const [fullProfile, rawRfqs, categories, activeCommitment, readinessData] =
    await Promise.all([
      getUmkmFullProfile(organization.id),
      listRfqs({
        statuses: ["OPEN", "AWARDED_PARTIAL"],
        visibility: "TERBUKA",
      }),
      listCategoriesHierarchy(),
      getUmkmActiveCapacityCommitment(organization.id),
      getReadinessDashboardData(organization.id),
    ]);

  const monthlyCapacity = fullProfile.capabilities.reduce(
    (sum, c) => sum + (c.monthlyCapacity ?? 0),
    0
  );
  const leadTimeDays =
    fullProfile.capabilities.length > 0
      ? Math.min(...fullProfile.capabilities.map((c) => c.leadTimeDays))
      : 21;
  const readinessScore = readinessData.snapshot.totalScore ?? 50;
  const capabilityTexts = fullProfile.capabilities.flatMap((c) => [
    c.category?.name ?? "",
    c.category?.slug ?? "",
    ...c.services,
  ]);
  const materials = fullProfile.capabilities.flatMap((c) => c.materials);
  const decorations = fullProfile.capabilities.flatMap((c) => c.decorations);

  // Tampilkan RFQ OPEN serta AWARDED_PARTIAL yang masih punya lot OPEN
  const availableRfqs = rawRfqs.filter(
    (rfq) =>
      rfq.status === "OPEN" ||
      (rfq.status === "AWARDED_PARTIAL" &&
        rfq.lots.some((lot) => lot.status === "OPEN"))
  );

  // Serialisasi data RFQ untuk Client Component
  const serializedRfqs = availableRfqs.map((rfq) => {
    const totalQuantity = rfq.items.reduce(
      (sum, item) => sum + (item.totalQuantity || 0),
      0
    );
    const openLotsCount = rfq.lots.filter((l) => l.status === "OPEN").length;
    const totalLotsCount = rfq.lots.length;
    const { targetLeadTimeDays } = getQuotationTimingInfo(
      rfq.quotationDeadline,
      rfq.targetDeliveryDate
    );
    const match = computeRealMatchScore({
      rfqCategoryType: rfq.categoryType,
      rfqTotalQty: totalQuantity,
      rfqDeliveryLocation: rfq.deliveryLocation,
      rfqFabrics: rfq.items.map((it) => it.fabricType),
      rfqDecorations: rfq.items
        .map((it) => it.decorationType)
        .filter((d): d is string => Boolean(d)),
      rfqTargetLeadTimeDays: targetLeadTimeDays,
      orgCity: organization.city,
      orgProvince: organization.province,
      readinessScore,
      monthlyCapacity,
      activeCommitment,
      leadTimeDays,
      capabilityTexts,
      materials,
      decorations,
    });
    return {
      id: rfq.id,
      rfqNumber: rfq.rfqNumber,
      title: rfq.title,
      status: rfq.status,
      openLotsCount,
      totalLotsCount,
      categoryType: rfq.categoryType,
      allocationMode: rfq.allocationMode,
      needSample: rfq.needSample,
      quotationDeadline: rfq.quotationDeadline.toISOString(),
      targetDeliveryDate: rfq.targetDeliveryDate.toISOString(),
      deliveryLocation: rfq.deliveryLocation,
      contextDescription: rfq.contextDescription,
      matchScore: match.score,
      matchReasons: match.reasons,
      industryOrg: rfq.industryOrg
        ? {
            name: rfq.industryOrg.name,
            city: rfq.industryOrg.city,
            verificationStatus: rfq.industryOrg.verificationStatus,
          }
        : null,
      totalQuantity,
      items: rfq.items.map((it) => ({
        id: it.id,
        name: it.name,
        fabricType: it.fabricType,
        materialProvidedByBuyer: it.materialProvidedByBuyer,
        totalQuantity: it.totalQuantity,
        sizes: it.sizes.map((s) => ({
          id: s.id,
          size: s.size,
          quantity: s.quantity,
        })),
      })),
    };
  });

  const userCapabilityCategories = fullProfile.capabilities.map(
    (c) => c.category?.name?.toLowerCase() || ""
  );

  return (
    <RfqSearchClient
      rfqs={serializedRfqs}
      categories={categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
      }))}
      userCapabilityCategories={userCapabilityCategories}
    />
  );
}
