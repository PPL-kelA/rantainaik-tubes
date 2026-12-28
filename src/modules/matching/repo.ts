import { db } from "@/lib/db";
import type { RankedCandidate } from "./rules";

export async function recordMatchEvents(
  rfqId: string,
  ranked: RankedCandidate[]
) {
  if (ranked.length === 0) return;

  await db.matchEvent.createMany({
    data: ranked.map((r) => ({
      rfqId,
      orgId: r.orgId,
      score: r.score,
      breakdown: r.breakdown as unknown as object,
      reasons: r.reasons as unknown as object,
    })),
  });
}

export async function listVerifiedUmkmCandidatesForMatching() {
  return db.organization.findMany({
    where: {
      type: "UMKM",
      verificationStatus: "VERIFIED",
    },
    include: {
      capabilities: {
        include: { category: { select: { id: true, name: true, slug: true } } },
      },
      readinessSnapshots: {
        orderBy: { calculatedAt: "desc" },
        take: 1,
      },
      quotations: {
        where: {
          status: {
            in: ["SUBMITTED", "SHORTLISTED", "RESUBMITTED", "ACCEPTED"],
          },
        },
        select: { allocatedCapacity: true },
      },
    },
    take: 100,
  });
}

export async function searchUmkmDirectoryRepo(params: {
  query?: string;
  city?: string;
  minCapacity?: number;
}) {
  return db.organization.findMany({
    where: {
      type: "UMKM",
      verificationStatus: "VERIFIED",
      ...(params.city
        ? { city: { contains: params.city, mode: "insensitive" } }
        : {}),
      ...(params.query
        ? {
            OR: [
              { name: { contains: params.query, mode: "insensitive" } },
              { city: { contains: params.query, mode: "insensitive" } },
              { province: { contains: params.query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      capabilities: true,
      readinessSnapshots: {
        orderBy: { calculatedAt: "desc" },
        take: 1,
      },
    },
    take: 50,
  });
}
