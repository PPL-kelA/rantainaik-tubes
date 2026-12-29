import {
  RuleBasedMatchingProvider,
  type MatchingRfqInput,
  type MatchingCandidateInput,
  type RankedCandidate,
} from "./rules";
import {
  listVerifiedUmkmCandidatesForMatching,
  recordMatchEvents,
  searchUmkmDirectoryRepo,
} from "./repo";

const matchingProvider = new RuleBasedMatchingProvider();

export async function rankAndLogCandidates(
  rfq: MatchingRfqInput,
  candidates: MatchingCandidateInput[]
): Promise<RankedCandidate[]> {
  const ranked = await matchingProvider.rankCandidates(rfq, candidates);
  await recordMatchEvents(rfq.id, ranked);
  return ranked;
}

export async function searchUmkmDirectory(params: {
  query?: string;
  city?: string;
  minCapacity?: number;
}) {
  return searchUmkmDirectoryRepo(params);
}

export interface RealCandidateSummary {
  orgId: string;
  orgName: string;
  city: string;
  province: string;
  monthlyCapacity: number;
  activeCommitment: number;
  readinessScore: number;
  readinessTier: string;
  score: number;
  reasons: string[];
  matchedLotNames: string[];
  alreadyInvited: boolean;
}

/**
 * Hitung skor kecocokan 0-100 & alasan terbaca dari data RFQ & kapabilitas UMKM nyata di DB.
 * Bersifat toleran terhadap input teks bebas (kategori, kain, dekorasi) agar selalu informatif.
 */
export function computeRealMatchScore(params: {
  rfqCategoryType: string;
  rfqTotalQty: number;
  rfqDeliveryLocation: string;
  rfqFabrics: string[];
  rfqDecorations: string[];
  rfqTargetLeadTimeDays: number;
  rfqLots?: Array<{ name: string; qtyTotal: number }>;
  orgCity: string;
  orgProvince: string;
  readinessScore: number;
  monthlyCapacity: number;
  activeCommitment: number;
  leadTimeDays: number;
  capabilityTexts: string[];
  materials: string[];
  decorations: string[];
}): { score: number; reasons: string[]; matchedLotNames: string[] } {
  const reasons: string[] = [];
  let score = 0;

  // 1. Kategori / jenis produk (max 25)
  const catLower = params.rfqCategoryType.toLowerCase();
  const hasCatMatch = params.capabilityTexts.some((t) =>
    t.toLowerCase().includes(catLower)
  );
  if (hasCatMatch) {
    score += 25;
    reasons.push(`Kategori ${params.rfqCategoryType} cocok`);
  } else if (params.capabilityTexts.length > 0) {
    score += 12;
    reasons.push("Memiliki profil kapabilitas konveksi");
  }

  // 2. Kapasitas tersedia (max 25)
  const availableCap = Math.max(
    0,
    params.monthlyCapacity - params.activeCommitment
  );
  if (params.monthlyCapacity <= 0) {
    score += 5;
  } else if (availableCap >= params.rfqTotalQty * 2) {
    score += 25;
    reasons.push("Kapasitas ≥2× kebutuhan");
  } else if (availableCap >= params.rfqTotalQty) {
    score += 20;
    reasons.push("Kapasitas mencukupi");
  } else if (availableCap >= Math.ceil(params.rfqTotalQty * 0.3)) {
    score += 12;
    reasons.push("Kapasitas cukup untuk sebagian / per lot");
  } else {
    score += 4;
  }

  // 3. Bahan & dekorasi (max 20)
  const fabricLower = params.rfqFabrics.map((f) => f.toLowerCase());
  const decoLower = params.rfqDecorations.map((d) => d.toLowerCase());
  const matMatch = params.materials.some((m) =>
    fabricLower.some(
      (f) => f.includes(m.toLowerCase()) || m.toLowerCase().includes(f)
    )
  );
  const decoMatch = params.decorations.some((d) =>
    decoLower.some(
      (x) => x.includes(d.toLowerCase()) || d.toLowerCase().includes(x)
    )
  );
  if (matMatch) {
    score += 10;
    reasons.push("Bahan kain sesuai");
  }
  if (decoMatch) {
    score += 10;
    reasons.push("Dekorasi dikuasai");
  }
  if (
    !matMatch &&
    !decoMatch &&
    (params.materials.length > 0 || params.decorations.length > 0)
  ) {
    score += 6;
  }

  // 4. Lead time (max 10)
  if (params.leadTimeDays <= params.rfqTargetLeadTimeDays) {
    score += 10;
    reasons.push(`Lead time ${params.leadTimeDays} hari memenuhi`);
  } else {
    score += 4;
  }

  // 5. Lokasi (max 10)
  const locLower = params.rfqDeliveryLocation.toLowerCase();
  if (locLower.includes(params.orgCity.toLowerCase())) {
    score += 10;
    reasons.push(`Satu kota (${params.orgCity})`);
  } else if (locLower.includes(params.orgProvince.toLowerCase())) {
    score += 7;
    reasons.push(`Satu provinsi (${params.orgProvince})`);
  } else {
    score += 4;
  }

  // 6. Readiness (max 10)
  const readinessPts = Math.round(
    (Math.max(0, Math.min(100, params.readinessScore)) / 100) * 10
  );
  score += readinessPts;
  if (params.readinessScore >= 60) {
    reasons.push(`Readiness ${params.readinessScore}/100`);
  }

  // Kecocokan per lot
  const matchedLotNames =
    params.rfqLots
      ?.filter(
        (lot) => availableCap >= lot.qtyTotal || params.monthlyCapacity === 0
      )
      .map((lot) => lot.name) ?? [];

  return {
    score: Math.min(100, Math.max(0, Math.round(score))),
    reasons: reasons.slice(0, 4),
    matchedLotNames,
  };
}

/**
 * Ambil daftar kandidat UMKM terverifikasi yang diranking untuk satu RFQ (T9).
 */
export async function listRankedCandidatesForRfq(params: {
  rfqCategoryType: string;
  rfqTotalQty: number;
  rfqDeliveryLocation: string;
  rfqFabrics: string[];
  rfqDecorations: string[];
  rfqTargetLeadTimeDays: number;
  rfqLots?: Array<{ name: string; qtyTotal: number }>;
  invitedOrgIds: string[];
}): Promise<RealCandidateSummary[]> {
  const orgs = await listVerifiedUmkmCandidatesForMatching();
  const invitedSet = new Set(params.invitedOrgIds);

  const ranked = orgs.map((org) => {
    const monthlyCapacity = org.capabilities.reduce(
      (sum, cap) => sum + (cap.monthlyCapacity ?? 0),
      0
    );
    const activeCommitment = org.quotations.reduce(
      (sum, q) => sum + q.allocatedCapacity,
      0
    );
    const leadTimeDays =
      org.capabilities.length > 0
        ? Math.min(...org.capabilities.map((c) => c.leadTimeDays))
        : 21;
    const latestSnapshot = org.readinessSnapshots[0];
    const readinessScore = latestSnapshot?.totalScore ?? 50;
    const readinessTier = latestSnapshot?.tier ?? "TAHAP_AWAL";

    const result = computeRealMatchScore({
      ...params,
      orgCity: org.city,
      orgProvince: org.province,
      readinessScore,
      monthlyCapacity,
      activeCommitment,
      leadTimeDays,
      capabilityTexts: org.capabilities.flatMap((c) => [
        c.category?.name ?? "",
        c.category?.slug ?? "",
        ...c.services,
      ]),
      materials: org.capabilities.flatMap((c) => c.materials),
      decorations: org.capabilities.flatMap((c) => c.decorations),
    });

    return {
      orgId: org.id,
      orgName: org.name,
      city: org.city,
      province: org.province,
      monthlyCapacity,
      activeCommitment,
      readinessScore,
      readinessTier,
      score: result.score,
      reasons: result.reasons,
      matchedLotNames: result.matchedLotNames,
      alreadyInvited: invitedSet.has(org.id),
    };
  });

  return ranked.sort(
    (a, b) => b.score - a.score || b.readinessScore - a.readinessScore
  );
}
