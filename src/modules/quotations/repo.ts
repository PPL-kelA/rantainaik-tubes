import { prisma } from "@/lib/prisma";

/**
 * Hook Q-07: Ketika Addendum RFQ diterbitkan, tandai penawaran aktif menjadi NEEDS_CONFIRMATION.
 */
export async function markQuotationsNeedsConfirmationOnAddendum(rfqId: string) {
  await prisma.quotation.updateMany({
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
 * Hitung komitmen kapasitas aktif UMKM dari penawaran aktif (Q-08).
 */
export async function getUmkmActiveCapacityCommitment(umkmOrgId: string): Promise<number> {
  const activeQuotations = await prisma.quotation.findMany({
    where: {
      umkmOrgId,
      status: { in: ["SUBMITTED", "SHORTLISTED", "RESUBMITTED", "ACCEPTED"] },
    },
    select: { allocatedCapacity: true },
  });
  return activeQuotations.reduce((sum, q) => sum + q.allocatedCapacity, 0);
}
