import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { canAccessRfq, type RfqVisibility } from "@/modules/rfq/rules";
import {
  findUmkmQuotationForRfq,
  getRfqForQuotation,
  getUmkmActiveCapacityCommitment,
  getUmkmOrgForQuotation,
} from "@/modules/quotations/repo";
import { getQuotationTimingInfo } from "@/modules/quotations/rules";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { QuotationFormClient } from "./QuotationFormClient";

export const dynamic = "force-dynamic";

interface QuotationFormPageProps {
  params: Promise<{ id: string }>;
}

export default async function UmkmQuotationFormPage({
  params,
}: QuotationFormPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  try {
    requireRole(session.user.role, ["UMKM"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const orgId = session.user.organizationId;
  if (!orgId) {
    return (
      <div className="border border-[#E5E7EB] bg-white p-6">
        <p className="text-sm text-[#B91C1C]">
          Organisasi UMKM tidak ditemukan untuk akun ini.
        </p>
      </div>
    );
  }

  const { id } = await params;
  const rfq = await getRfqForQuotation(id);
  if (!rfq) {
    notFound();
  }

  // R-06: visibilitas RFQ UNDANGAN
  const invitedOrgIds = rfq.invitations.map((i) => i.umkmOrgId);
  if (!canAccessRfq(rfq.visibility as RfqVisibility, orgId, invitedOrgIds)) {
    return (
      <div className="w-full space-y-0 divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
        <div className="p-6 sm:p-8 space-y-3">
          <Link
            href="/umkm/rfq"
            className="inline-flex items-center gap-1.5 text-xs text-[#5B6475] hover:text-[#0E1422]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Cari RFQ
          </Link>
          <h1 className="font-heading text-xl font-semibold text-[#0E1422]">
            Akses Terbatas (R-06)
          </h1>
          <p className="text-sm text-[#5B6475]">
            RFQ ini bersifat UNDANGAN dan hanya dapat ditawar oleh UMKM yang
            telah diundang oleh pihak industri.
          </p>
        </div>
      </div>
    );
  }

  const [umkmOrg, existingQuotation] = await Promise.all([
    getUmkmOrgForQuotation(orgId),
    findUmkmQuotationForRfq(rfq.id, orgId),
  ]);

  const existingActiveCommitment = await getUmkmActiveCapacityCommitment(
    orgId,
    existingQuotation?.id
  );

  const monthlyCapacity =
    umkmOrg?.capabilities.reduce(
      (sum, cap) => sum + (cap.monthlyCapacity ?? 0),
      0
    ) ?? 0;

  const { isDeadlinePassed, targetLeadTimeDays } = getQuotationTimingInfo(
    rfq.quotationDeadline,
    rfq.targetDeliveryDate
  );

  const serializedRfq = {
    id: rfq.id,
    rfqNumber: rfq.rfqNumber,
    title: rfq.title,
    status: rfq.status,
    allocationMode: rfq.allocationMode,
    maxLotsPerUmkm: rfq.maxLotsPerUmkm,
    materialConsistencyRule: rfq.materialConsistencyRule,
    pricePolicy: rfq.pricePolicy,
    defaultMaterialRef:
      rfq.referenceStandard &&
      typeof rfq.referenceStandard === "object" &&
      typeof (rfq.referenceStandard as Record<string, unknown>)
        .colorReference === "string"
        ? String(
            (rfq.referenceStandard as Record<string, unknown>).colorReference
          )
        : (rfq.items[0]?.fabricType ?? ""),
    quotationDeadline: rfq.quotationDeadline.toISOString(),
    targetDeliveryDate: rfq.targetDeliveryDate.toISOString(),
    targetLeadTimeDays,
    needSample: rfq.needSample,
    sampleCount: rfq.sampleCount,
    sampleCostBearer: rfq.sampleCostBearer,
    industryOrgName: rfq.industryOrg?.name ?? "Perusahaan Mitra Industri",
    industryOrgCity: rfq.industryOrg?.city ?? "",
    items: rfq.items.map((item) => ({
      id: item.id,
      name: item.name,
      fabricType: item.fabricType,
      color: item.color,
      decorationType: item.decorationType,
      totalQuantity: item.totalQuantity,
      sizes: item.sizes.map((s) => ({ size: s.size, quantity: s.quantity })),
    })),
    lots: rfq.lots.map((lot) => ({
      id: lot.id,
      name: lot.name,
      qtyTotal: lot.qtyTotal,
      status: lot.status,
      sizes: lot.sizes.map((s) => ({
        rfqItemId: s.rfqItemId,
        size: s.size,
        quantity: s.quantity,
      })),
    })),
    requirements: rfq.requirements.map((req) => ({
      id: req.id,
      type: req.type,
      description: req.description,
      isMandatory: req.isMandatory,
    })),
  };

  const serializedExisting = existingQuotation
    ? {
        id: existingQuotation.id,
        version: existingQuotation.version,
        status: existingQuotation.status,
        validUntil: existingQuotation.validUntil.toISOString().slice(0, 10),
        includePpn: existingQuotation.includePpn,
        leadTimeDays: existingQuotation.leadTimeDays,
        allocatedCapacity: existingQuotation.allocatedCapacity,
        fulfillableDate: existingQuotation.fulfillableDate
          .toISOString()
          .slice(0, 10),
        shippingBearer: existingQuotation.shippingBearer ?? "",
        rejectPolicy: existingQuotation.rejectPolicy ?? "",
        notes: existingQuotation.notes ?? "",
        items: existingQuotation.items.map((it) => ({
          rfqItemId: it.rfqItemId,
          unitPrice: Number(it.unitPrice),
          quantity: it.quantity,
          offeredMaterial: it.offeredMaterial,
          materialStatus:
            it.materialStatus === "ALTERNATIF"
              ? ("ALTERNATIF" as const)
              : ("SESUAI" as const),
          offeredDecoration: it.offeredDecoration ?? "",
        })),
        extraCosts: existingQuotation.extraCosts.map((c) => ({
          name: c.name,
          amount: Number(c.amount),
          unit:
            c.unit === "PER_PCS"
              ? ("PER_PCS" as const)
              : ("SEKALI" as const),
        })),
        compliances: existingQuotation.compliances.map((c) => ({
          requirementId: c.requirementId,
          answer: c.answer,
          notes: c.notes ?? "",
        })),
        lots: existingQuotation.lots.map((l) => ({
          rfqLotId: l.rfqLotId,
          unitPrice: Number(l.unitPrice),
          leadTimeDays: l.leadTimeDays,
          allocatedCapacity: l.allocatedCapacity,
          materialSource: l.materialSource,
          willingEqualPrice: l.willingEqualPrice,
          willingExtraLot: l.willingExtraLot,
        })),
      }
    : null;

  return (
    <QuotationFormClient
      rfq={serializedRfq}
      existing={serializedExisting}
      umkmVerificationStatus={umkmOrg?.verificationStatus ?? "PENDING"}
      monthlyCapacity={monthlyCapacity}
      existingActiveCommitment={existingActiveCommitment}
      isDeadlinePassed={isDeadlinePassed}
    />
  );
}
