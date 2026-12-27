import { db } from "@/lib/db";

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
          rfqNumber: true,
          title: true,
          allocationMode: true,
          industryOrg: { select: { name: true, city: true } },
          lots: { select: { id: true, name: true } },
        },
      },
      items: true,
      lots: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Hitung komitmen kapasitas aktif UMKM dari penawaran aktif (Q-08).
 */
export async function getUmkmActiveCapacityCommitment(
  umkmOrgId: string
): Promise<number> {
  const activeQuotations = await db.quotation.findMany({
    where: {
      umkmOrgId,
      status: { in: ["SUBMITTED", "SHORTLISTED", "RESUBMITTED", "ACCEPTED"] },
    },
    select: { allocatedCapacity: true },
  });
  return activeQuotations.reduce((sum, q) => sum + q.allocatedCapacity, 0);
}
