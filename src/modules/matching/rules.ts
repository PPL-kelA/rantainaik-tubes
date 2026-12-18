/**
 * Matching Rule-Based (Spec 7.6 & 23-architecture-stack.md)
 * PBI-143: MatchingProvider, 8 filter wajib (Tahap A), skor 0-100 (Tahap B), tie-break, alasan terbaca.
 */

export interface MatchingRfqInput {
  id: string;
  allocationMode: "TUNGGAL" | "LOT";
  categoryId: string;
  parentCategoryId?: string | null;
  requiredService: string;
  requiredDecorations: string[];
  requiredFabrics: string[];
  materialProvidedByBuyer: boolean;
  requiredCertifications: string[];
  deliveryCity?: string | null;
  deliveryProvince?: string | null;
  deliveryIsland?: string | null;
  requireServiceArea?: boolean;
  totalQuantity: number;
  allowPartialFulfillment?: boolean;
  targetLeadTimeDays: number;
  keywords?: string[];
  lots?: Array<{ name: string; qtyTotal: number }>;
}

export interface CandidateCapabilityInput {
  categoryId: string;
  parentCategoryId?: string | null;
  services: string[];
  fabrics: string[];
  decorations: string[];
  monthlyCapacity: number;
  activeCommitment: number;
  moq: number;
  leadTimeDays: number;
  serviceAreas: string[];
  keywords?: string[];
}

export interface MatchingCandidateInput {
  orgId: string;
  orgName: string;
  verificationStatus: "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";
  city: string;
  province: string;
  island?: string;
  readinessScore: number;
  avgResponseHours: number;
  avgRating: number;
  hasTransactionHistory: boolean;
  capabilities: CandidateCapabilityInput[];
  validCertifications: string[];
}

export interface ScoreBreakdown {
  category: number; // max 25
  capacity: number; // max 20
  materialAndDecoration: number; // max 15
  leadTime: number; // max 10
  location: number; // max 10
  readiness: number; // max 10
  reputation: number; // max 10
}

export interface RankedCandidate {
  orgId: string;
  orgName: string;
  score: number;
  breakdown: ScoreBreakdown;
  reasons: string[];
  matchedLotNames: string[];
  readinessScore: number;
  avgResponseHours: number;
}

export interface MatchingWeights {
  categoryMax: number;
  capacityMax: number;
  materialAndDecorationMax: number;
  leadTimeMax: number;
  locationMax: number;
  readinessMax: number;
  reputationMax: number;
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  categoryMax: 25,
  capacityMax: 20,
  materialAndDecorationMax: 15,
  leadTimeMax: 10,
  locationMax: 10,
  readinessMax: 10,
  reputationMax: 10,
};

export interface MatchingProvider {
  rankCandidates(
    rfq: MatchingRfqInput,
    candidates: MatchingCandidateInput[],
    weights?: MatchingWeights
  ): Promise<RankedCandidate[]>;
}

function findBestCapability(
  rfq: MatchingRfqInput,
  candidate: MatchingCandidateInput
): CandidateCapabilityInput | undefined {
  return (
    candidate.capabilities.find((c) => c.categoryId === rfq.categoryId) ??
    candidate.capabilities.find(
      (c) =>
        rfq.parentCategoryId &&
        (c.categoryId === rfq.parentCategoryId ||
          c.parentCategoryId === rfq.parentCategoryId)
    ) ??
    candidate.capabilities[0]
  );
}

/**
 * Tahap A: 8 filter wajib. Gagal berarti tidak menjadi kandidat.
 */
export function passesMandatoryFilters(
  rfq: MatchingRfqInput,
  candidate: MatchingCandidateInput,
  lotQtyOverride?: number
): { passed: boolean; failedReasons: string[] } {
  const failedReasons: string[] = [];
  const targetQty = lotQtyOverride ?? rfq.totalQuantity;

  // 1. Akun UMKM VERIFIED
  if (candidate.verificationStatus !== "VERIFIED") {
    failedReasons.push("Akun UMKM belum VERIFIED");
  }

  const cap = findBestCapability(rfq, candidate);
  // 2. Kapabilitas kategori/subkategori dan layanan
  const hasCategoryMatch =
    cap &&
    (cap.categoryId === rfq.categoryId ||
      (rfq.parentCategoryId != null &&
        (cap.categoryId === rfq.parentCategoryId ||
          cap.parentCategoryId === rfq.parentCategoryId)));
  const hasServiceMatch = cap && cap.services.includes(rfq.requiredService);
  if (!hasCategoryMatch || !hasServiceMatch) {
    failedReasons.push("Kategori atau layanan tidak sesuai");
  }

  if (cap) {
    // 3. Kapasitas bulanan >= kebutuhan (atau >= 30% bila parsial)
    const minCap = rfq.allowPartialFulfillment
      ? Math.ceil(targetQty * 0.3)
      : targetQty;
    if (cap.monthlyCapacity < minCap) {
      failedReasons.push(
        `Kapasitas ${cap.monthlyCapacity} pcs/bulan kurang dari kebutuhan ${minCap} pcs`
      );
    }

    // 4. MOQ UMKM <= qty RFQ/lot
    if (cap.moq > targetQty) {
      failedReasons.push(
        `MOQ ${cap.moq} pcs melebihi kebutuhan ${targetQty} pcs`
      );
    }

    // 5. Menguasai dekorasi yang diminta
    const missingDeco = rfq.requiredDecorations.filter(
      (d) => !cap.decorations.includes(d)
    );
    if (missingDeco.length > 0) {
      failedReasons.push(`Belum menguasai dekorasi: ${missingDeco.join(", ")}`);
    }

    // 6. Dapat mengerjakan jenis bahan (kecuali bahan disediakan pembeli)
    if (!rfq.materialProvidedByBuyer && rfq.requiredFabrics.length > 0) {
      const missingFabrics = rfq.requiredFabrics.filter(
        (f) => !cap.fabrics.includes(f)
      );
      if (missingFabrics.length > 0) {
        failedReasons.push(
          `Belum mendukung bahan: ${missingFabrics.join(", ")}`
        );
      }
    }

    // 8. Area layanan mencakup lokasi pengiriman
    if (
      (rfq.requireServiceArea ?? true) &&
      rfq.deliveryCity &&
      cap.serviceAreas.length > 0
    ) {
      const areaOk =
        cap.serviceAreas.includes(rfq.deliveryCity) ||
        (rfq.deliveryProvince != null &&
          cap.serviceAreas.includes(rfq.deliveryProvince));
      if (!areaOk) {
        failedReasons.push("Area layanan tidak mencakup lokasi pengiriman");
      }
    }
  }

  // 7. Memiliki semua sertifikasi wajib
  const missingCerts = rfq.requiredCertifications.filter(
    (cert) => !candidate.validCertifications.includes(cert)
  );
  if (missingCerts.length > 0) {
    failedReasons.push(`Sertifikasi wajib kurang: ${missingCerts.join(", ")}`);
  }

  return {
    passed: failedReasons.length === 0,
    failedReasons,
  };
}

/**
 * Tahap B: Hitung skor kecocokan 0-100 dan alasan terbaca.
 */
export function scoreCandidate(
  rfq: MatchingRfqInput,
  candidate: MatchingCandidateInput,
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
  lotQtyOverride?: number
): { score: number; breakdown: ScoreBreakdown; reasons: string[] } {
  const cap = findBestCapability(rfq, candidate);
  const targetQty = lotQtyOverride ?? rfq.totalQuantity;
  const reasons: string[] = [];

  // 1. Kategori & kata kunci (maks 25)
  let category = 0;
  if (cap) {
    if (cap.categoryId === rfq.categoryId) {
      category = 20;
      reasons.push("Kategori sama");
    } else if (
      rfq.parentCategoryId &&
      cap.parentCategoryId === rfq.parentCategoryId
    ) {
      category = 10;
    }
    const rfqKw = rfq.keywords ?? [];
    const capKw = cap.keywords ?? [];
    const kwOverlap = rfqKw.filter((k) => capKw.includes(k)).length;
    category = Math.min(
      weights.categoryMax,
      category + Math.min(5, kwOverlap * 2)
    );
  }

  // 2. Kapasitas tersedia (maks 20)
  let capacity = 0;
  if (cap && targetQty > 0) {
    const available = Math.max(0, cap.monthlyCapacity - cap.activeCommitment);
    const ratio = available / targetQty;
    if (ratio >= 1.5) {
      capacity = weights.capacityMax;
      reasons.push(`Kapasitas ${ratio.toFixed(1)}x kebutuhan`);
    } else {
      capacity = Math.round((ratio / 1.5) * weights.capacityMax);
    }
  }

  // 3. Kemampuan bahan & dekorasi (maks 15)
  let materialAndDecoration = 0;
  if (cap) {
    const fabricMatches = rfq.requiredFabrics.filter((f) =>
      cap.fabrics.includes(f)
    ).length;
    const decoMatches = rfq.requiredDecorations.filter((d) =>
      cap.decorations.includes(d)
    ).length;
    const totalReq = Math.max(
      1,
      rfq.requiredFabrics.length + rfq.requiredDecorations.length
    );
    materialAndDecoration = Math.round(
      ((fabricMatches + decoMatches) / totalReq) *
        weights.materialAndDecorationMax
    );
    if (decoMatches > 0) {
      reasons.push(`${rfq.requiredDecorations.join(", ")} dikuasai`);
    }
  }

  // 4. Lead time (maks 10)
  let leadTime = 0;
  if (cap) {
    if (cap.leadTimeDays <= rfq.targetLeadTimeDays) {
      leadTime = weights.leadTimeMax;
    } else {
      const overRatio = rfq.targetLeadTimeDays / cap.leadTimeDays;
      leadTime = Math.max(0, Math.round(overRatio * weights.leadTimeMax));
    }
  }

  // 5. Lokasi (maks 10)
  let location = 2;
  if (rfq.deliveryCity && candidate.city === rfq.deliveryCity) {
    location = weights.locationMax;
    reasons.push(`Satu kota (${candidate.city})`);
  } else if (
    rfq.deliveryProvince &&
    candidate.province === rfq.deliveryProvince
  ) {
    location = 7;
  } else if (rfq.deliveryIsland && candidate.island === rfq.deliveryIsland) {
    location = 4;
  }

  // 6. Readiness Score (maks 10)
  const readiness = Math.round(
    (Math.min(100, Math.max(0, candidate.readinessScore)) / 100) *
      weights.readinessMax
  );

  // 7. Reputasi (maks 10, belum ada riwayat = nilai netral 5)
  const reputation = candidate.hasTransactionHistory
    ? Math.round(
        (Math.min(5, Math.max(0, candidate.avgRating)) / 5) *
          weights.reputationMax
      )
    : 5;

  const breakdown: ScoreBreakdown = {
    category,
    capacity,
    materialAndDecoration,
    leadTime,
    location,
    readiness,
    reputation,
  };

  const score =
    category +
    capacity +
    materialAndDecoration +
    leadTime +
    location +
    readiness +
    reputation;

  return { score, breakdown, reasons };
}

export class RuleBasedMatchingProvider implements MatchingProvider {
  async rankCandidates(
    rfq: MatchingRfqInput,
    candidates: MatchingCandidateInput[],
    weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS
  ): Promise<RankedCandidate[]> {
    const results: RankedCandidate[] = [];

    for (const candidate of candidates) {
      if (rfq.allocationMode === "LOT" && rfq.lots && rfq.lots.length > 0) {
        const matchedLotNames: string[] = [];
        let bestLotScore: {
          score: number;
          breakdown: ScoreBreakdown;
          reasons: string[];
        } | null = null;

        for (const lot of rfq.lots) {
          const filter = passesMandatoryFilters(rfq, candidate, lot.qtyTotal);
          if (filter.passed) {
            matchedLotNames.push(lot.name);
            const scored = scoreCandidate(
              rfq,
              candidate,
              weights,
              lot.qtyTotal
            );
            if (!bestLotScore || scored.score > bestLotScore.score) {
              bestLotScore = scored;
            }
          }
        }

        if (matchedLotNames.length > 0 && bestLotScore) {
          results.push({
            orgId: candidate.orgId,
            orgName: candidate.orgName,
            score: bestLotScore.score,
            breakdown: bestLotScore.breakdown,
            reasons: [
              ...bestLotScore.reasons,
              `Cocok untuk Lot ${matchedLotNames.join(", ")}`,
            ],
            matchedLotNames,
            readinessScore: candidate.readinessScore,
            avgResponseHours: candidate.avgResponseHours,
          });
        }
      } else {
        const filter = passesMandatoryFilters(rfq, candidate);
        if (!filter.passed) continue;

        const scored = scoreCandidate(rfq, candidate, weights);
        results.push({
          orgId: candidate.orgId,
          orgName: candidate.orgName,
          score: scored.score,
          breakdown: scored.breakdown,
          reasons: scored.reasons,
          matchedLotNames: [],
          readinessScore: candidate.readinessScore,
          avgResponseHours: candidate.avgResponseHours,
        });
      }
    }

    // Urutan: skor tertinggi, tie-break Readiness Score, lalu waktu respons rata-rata
    return results.sort(
      (a, b) =>
        b.score - a.score ||
        b.readinessScore - a.readinessScore ||
        a.avgResponseHours - b.avgResponseHours
    );
  }
}
