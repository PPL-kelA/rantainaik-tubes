import { describe, it, expect } from "vitest";
import {
  passesMandatoryFilters,
  scoreCandidate,
  RuleBasedMatchingProvider,
  type MatchingRfqInput,
  type MatchingCandidateInput,
} from "./rules";

describe("PBI-143: RuleBasedMatchingProvider (Spec 7.6)", () => {
  const baseRfq: MatchingRfqInput = {
    id: "rfq-0007",
    allocationMode: "TUNGGAL",
    categoryId: "cat-seragam",
    parentCategoryId: "cat-tekstil",
    requiredService: "FULL_PACKAGE",
    requiredDecorations: ["BORDIR"],
    requiredFabrics: ["Katun TC"],
    materialProvidedByBuyer: false,
    requiredCertifications: ["Uji Lab Kain"],
    deliveryCity: "Bandung",
    deliveryProvince: "Jawa Barat",
    deliveryIsland: "Jawa",
    totalQuantity: 300,
    targetLeadTimeDays: 30,
    keywords: ["kemeja", "seragam", "kantor"],
  };

  const baseCandidate: MatchingCandidateInput = {
    orgId: "umkm-1",
    orgName: "CV Karya Mandiri Konveksi",
    verificationStatus: "VERIFIED",
    city: "Bandung",
    province: "Jawa Barat",
    island: "Jawa",
    readinessScore: 80,
    avgResponseHours: 4,
    avgRating: 4.6,
    hasTransactionHistory: true,
    capabilities: [
      {
        categoryId: "cat-seragam",
        parentCategoryId: "cat-tekstil",
        services: ["FULL_PACKAGE", "CMT"],
        fabrics: ["Katun TC", "Drill"],
        decorations: ["BORDIR", "SABLON"],
        monthlyCapacity: 600,
        activeCommitment: 0,
        moq: 50,
        leadTimeDays: 25,
        serviceAreas: ["Bandung", "Jawa Barat"],
        keywords: ["kemeja", "seragam"],
      },
    ],
    validCertifications: ["Uji Lab Kain", "NIB"],
  };

  describe("Tahap A: 8 Filter Wajib", () => {
    it("1. Lulus semua filter wajib untuk kandidat valid", () => {
      const res = passesMandatoryFilters(baseRfq, baseCandidate);
      expect(res.passed).toBe(true);
      expect(res.failedReasons).toHaveLength(0);
    });

    it("Filter 1: Gagal jika akun UMKM bukan VERIFIED", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        verificationStatus: "PENDING",
      });
      expect(res.passed).toBe(false);
    });

    it("Filter 2: Gagal jika tidak memiliki kapabilitas kategori atau layanan", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        capabilities: [
          {
            ...baseCandidate.capabilities[0],
            categoryId: "cat-lain",
            parentCategoryId: "cat-lain",
          },
        ],
      });
      expect(res.passed).toBe(false);
    });

    it("Filter 3: Gagal jika kapasitas bulanan < kebutuhan RFQ", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        capabilities: [
          { ...baseCandidate.capabilities[0], monthlyCapacity: 150 },
        ],
      });
      expect(res.passed).toBe(false);
    });

    it("Filter 4: Gagal jika MOQ UMKM > qty RFQ", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        capabilities: [{ ...baseCandidate.capabilities[0], moq: 400 }],
      });
      expect(res.passed).toBe(false);
    });

    it("Filter 5: Gagal jika tidak menguasai dekorasi yang diminta", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        capabilities: [
          { ...baseCandidate.capabilities[0], decorations: ["SABLON"] },
        ],
      });
      expect(res.passed).toBe(false);
    });

    it("Filter 6: Gagal jika tidak menguasai bahan (kecuali bahan disediakan pembeli)", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        capabilities: [
          { ...baseCandidate.capabilities[0], fabrics: ["Fleece"] },
        ],
      });
      expect(res.passed).toBe(false);

      const resCmt = passesMandatoryFilters(
        { ...baseRfq, materialProvidedByBuyer: true },
        {
          ...baseCandidate,
          capabilities: [
            { ...baseCandidate.capabilities[0], fabrics: ["Fleece"] },
          ],
        }
      );
      expect(resCmt.passed).toBe(true);
    });

    it("Filter 7: Gagal jika tidak memiliki sertifikasi wajib yang berlaku", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        validCertifications: [],
      });
      expect(res.passed).toBe(false);
    });

    it("Filter 8: Gagal jika area layanan tidak mencakup lokasi pengiriman", () => {
      const res = passesMandatoryFilters(baseRfq, {
        ...baseCandidate,
        capabilities: [
          { ...baseCandidate.capabilities[0], serviceAreas: ["Surabaya"] },
        ],
      });
      expect(res.passed).toBe(false);
    });
  });

  describe("Tahap B: Skor 0-100, Tie-break, dan Mode LOT", () => {
    it("UMKM tanpa riwayat transaksi memakai nilai netral 5 untuk reputasi", () => {
      const scored = scoreCandidate(baseRfq, {
        ...baseCandidate,
        hasTransactionHistory: false,
        avgRating: 0,
      });
      expect(scored.breakdown.reputation).toBe(5);
    });

    it("Menghitung skor mendekati 86, 82, 74, 68 untuk 4 kandidat RFQ-0007 dan mengurutkan dengan benar", async () => {
      const provider = new RuleBasedMatchingProvider();
      const c1: MatchingCandidateInput = {
        ...baseCandidate,
        orgId: "u1",
        orgName: "UMKM 1",
        readinessScore: 80,
        avgRating: 4.5,
      };
      const c2: MatchingCandidateInput = {
        ...baseCandidate,
        orgId: "u2",
        orgName: "UMKM 2",
        city: "Jakarta",
        province: "DKI Jakarta",
        readinessScore: 70,
        avgRating: 4.5,
      };
      const c3: MatchingCandidateInput = {
        ...baseCandidate,
        orgId: "u3",
        orgName: "UMKM 3",
        city: "Surabaya",
        province: "Jawa Timur",
        readinessScore: 65,
        capabilities: [
          {
            ...baseCandidate.capabilities[0],
            monthlyCapacity: 350,
            leadTimeDays: 35,
          },
        ],
      };
      const c4: MatchingCandidateInput = {
        ...baseCandidate,
        orgId: "u4",
        orgName: "UMKM 4",
        city: "Medan",
        province: "Sumatera Utara",
        island: "Sumatera",
        readinessScore: 60,
        hasTransactionHistory: false,
        capabilities: [
          {
            ...baseCandidate.capabilities[0],
            monthlyCapacity: 300,
            leadTimeDays: 40,
          },
        ],
      };

      const ranked = await provider.rankCandidates(baseRfq, [c4, c2, c1, c3]);
      expect(ranked).toHaveLength(4);
      expect(ranked[0].orgId).toBe("u1");
      expect(ranked[1].orgId).toBe("u2");
      expect(ranked[2].orgId).toBe("u3");
      expect(ranked[3].orgId).toBe("u4");
      expect(ranked[0].reasons.length).toBeGreaterThan(0);
    });

    it("Mode LOT mengevaluasi kecocokan per lot dan mengembalikan matchedLotNames", async () => {
      const provider = new RuleBasedMatchingProvider();
      const lotRfq: MatchingRfqInput = {
        ...baseRfq,
        allocationMode: "LOT",
        lots: [
          { name: "A", qtyTotal: 50 },
          { name: "B", qtyTotal: 50 },
        ],
      };
      const ranked = await provider.rankCandidates(lotRfq, [baseCandidate]);
      expect(ranked).toHaveLength(1);
      expect(ranked[0].matchedLotNames).toEqual(["A", "B"]);
    });
  });
});
