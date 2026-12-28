import { db } from "@/lib/db";
import type { ComplianceAnswer, QuotationStatus } from "@prisma/client";

/**
 * Hook Q-07: Ketika Addendum RFQ diterbitkan, tandai penawaran aktif menjadi NEEDS_CONFIRMATION.
 */
export async function markQuotationsNeedsConfirmationOnAddendum(rfqId: string) {
  await db.quotation.updateMany({
    where: {
      rfqId,
      status: { in: ["SUBMITTED", "SHORTLISTED", "RESUBMITTED"] },
    },
    data: {
      status: "NEEDS_CONFIRMATION",
    },
  });
}

/**
 * Daftar penawaran milik satu organisasi UMKM (PBI-139/150).
 */
export async function listUmkmQuotations(umkmOrgId: string) {
  return db.quotation.findMany({
    where: { umkmOrgId },
    include: {
      rfq: {
        select: {
          id: true,
          rfqNumber: true,
          title: true,
          allocationMode: true,
          quotationDeadline: true,
          status: true,
          industryOrg: { select: { name: true, city: true } },
          lots: { select: { id: true, name: true, qtyTotal: true } },
          requirements: { select: { id: true } },
        },
      },
      items: true,
      extraCosts: true,
      compliances: true,
      lots: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Hitung komitmen kapasitas aktif UMKM dari penawaran aktif (Q-08).
 */
export async function getUmkmActiveCapacityCommitment(
  umkmOrgId: string,
  excludeQuotationId?: string
): Promise<number> {
  const activeQuotations = await db.quotation.findMany({
    where: {
      umkmOrgId,
      ...(excludeQuotationId ? { id: { not: excludeQuotationId } } : {}),
      status: { in: ["SUBMITTED", "SHORTLISTED", "RESUBMITTED", "ACCEPTED"] },
    },
    select: { allocatedCapacity: true },
  });
  return activeQuotations.reduce((sum, q) => sum + q.allocatedCapacity, 0);
}

/**
 * Ambil detail penawaran lengkap beserta relasi untuk validasi otorisasi (Q-04) & form edit/revisi.
 */
export async function findQuotationById(quotationId: string) {
  return db.quotation.findUnique({
    where: { id: quotationId },
    include: {
      rfq: {
        include: {
          industryOrg: { select: { id: true, name: true, city: true } },
          items: { include: { sizes: true } },
          lots: { include: { sizes: true } },
          requirements: true,
          invitations: true,
        },
      },
      umkmOrg: { select: { id: true, name: true, verificationStatus: true } },
      items: true,
      extraCosts: true,
      compliances: true,
      lots: true,
    },
  });
}

/**
 * Ambil penawaran terbaru milik UMKM pada suatu RFQ.
 */
export async function findUmkmQuotationForRfq(
  rfqId: string,
  umkmOrgId: string
) {
  return db.quotation.findFirst({
    where: { rfqId, umkmOrgId },
    include: {
      items: true,
      extraCosts: true,
      compliances: true,
      lots: true,
    },
    orderBy: [{ version: "desc" }, { updatedAt: "desc" }],
  });
}

export async function getRfqForQuotation(rfqIdOrNumber: string) {
  const byId = await db.rfq.findUnique({
    where: { id: rfqIdOrNumber },
    include: {
      items: { include: { sizes: true } },
      lots: { include: { sizes: true } },
      requirements: true,
      invitations: true,
      industryOrg: { select: { id: true, name: true, city: true } },
    },
  });
  if (byId) return byId;

  return db.rfq.findUnique({
    where: { rfqNumber: rfqIdOrNumber },
    include: {
      items: { include: { sizes: true } },
      lots: { include: { sizes: true } },
      requirements: true,
      invitations: true,
      industryOrg: { select: { id: true, name: true, city: true } },
    },
  });
}

export async function getUmkmOrgForQuotation(umkmOrgId: string) {
  return db.organization.findUnique({
    where: { id: umkmOrgId },
    select: {
      id: true,
      name: true,
      type: true,
      verificationStatus: true,
      capabilities: {
        select: { monthlyCapacity: true },
      },
    },
  });
}

export interface PersistQuotationData {
  rfqId: string;
  umkmOrgId: string;
  version: number;
  validUntil: Date;
  includePpn: boolean;
  leadTimeDays: number;
  allocatedCapacity: number;
  fulfillableDate: Date;
  shippingBearer: string | null;
  rejectPolicy: string | null;
  totalAmount: bigint;
  compliancePercent: number;
  notes: string | null;
  status: QuotationStatus;
  items: Array<{
    rfqItemId: string;
    unitPrice: bigint;
    quantity: number;
    offeredMaterial: string;
    materialStatus: string;
    offeredDecoration: string | null;
  }>;
  extraCosts: Array<{
    name: string;
    amount: bigint;
    unit: string;
  }>;
  compliances: Array<{
    requirementId: string;
    answer: ComplianceAnswer;
    notes: string | null;
  }>;
  lots: Array<{
    rfqLotId: string;
    unitPrice: bigint;
    leadTimeDays: number;
    allocatedCapacity: number;
    materialSource: string;
    willingEqualPrice: boolean;
    willingExtraLot: boolean;
  }>;
}

export async function createQuotationRecord(data: PersistQuotationData) {
  return db.$transaction(
    async (tx) => {
      return tx.quotation.create({
        data: {
          rfqId: data.rfqId,
          umkmOrgId: data.umkmOrgId,
          version: data.version,
          validUntil: data.validUntil,
          includePpn: data.includePpn,
          leadTimeDays: data.leadTimeDays,
          allocatedCapacity: data.allocatedCapacity,
          fulfillableDate: data.fulfillableDate,
          shippingBearer: data.shippingBearer,
          rejectPolicy: data.rejectPolicy,
          totalAmount: data.totalAmount,
          compliancePercent: data.compliancePercent,
          notes: data.notes,
          status: data.status,
          items: { create: data.items },
          extraCosts: { create: data.extraCosts },
          compliances: { create: data.compliances },
          lots: { create: data.lots },
        },
        include: {
          items: true,
          extraCosts: true,
          compliances: true,
          lots: true,
        },
      });
    },
    { maxWait: 10000, timeout: 20000 }
  );
}

export async function updateQuotationRecord(
  quotationId: string,
  data: PersistQuotationData
) {
  return db.$transaction(
    async (tx) => {
      await tx.quotationItem.deleteMany({ where: { quotationId } });
      await tx.quotationExtraCost.deleteMany({ where: { quotationId } });
      await tx.quotationCompliance.deleteMany({ where: { quotationId } });
      await tx.quotationLot.deleteMany({ where: { quotationId } });

      return tx.quotation.update({
        where: { id: quotationId },
        data: {
          version: data.version,
          validUntil: data.validUntil,
          includePpn: data.includePpn,
          leadTimeDays: data.leadTimeDays,
          allocatedCapacity: data.allocatedCapacity,
          fulfillableDate: data.fulfillableDate,
          shippingBearer: data.shippingBearer,
          rejectPolicy: data.rejectPolicy,
          totalAmount: data.totalAmount,
          compliancePercent: data.compliancePercent,
          notes: data.notes,
          status: data.status,
          items: { create: data.items },
          extraCosts: { create: data.extraCosts },
          compliances: { create: data.compliances },
          lots: { create: data.lots },
        },
        include: {
          items: true,
          extraCosts: true,
          compliances: true,
          lots: true,
        },
      });
    },
    { maxWait: 10000, timeout: 20000 }
  );
}

export async function updateQuotationStatus(
  quotationId: string,
  status: QuotationStatus
) {
  return db.quotation.update({
    where: { id: quotationId },
    data: { status },
  });
}
