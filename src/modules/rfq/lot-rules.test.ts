import { describe, it, expect } from "vitest";
import {
  splitIntoLots,
  validateLotAllocation,
  type LotAllocationInput,
} from "./lot-rules";

describe("PBI-140 & PBI-141: Alokasi Lot & Validasi R-08..R-12", () => {
  describe("splitIntoLots (PBI-140)", () => {
    it("RFQ-0008: membagi 200 kemeja menjadi 4 lot sesuai tabel spec", () => {
      const sizes = [
        { size: "S", quantity: 20 },
        { size: "M", quantity: 70 },
        { size: "L", quantity: 70 },
        { size: "XL", quantity: 30 },
        { size: "XXL", quantity: 10 },
      ];

      const lots = splitIntoLots(sizes, 4);
      expect(lots).toHaveLength(4);
      expect(lots.map((l) => l.name)).toEqual(["A", "B", "C", "D"]);

      // A dan B: 5/18/18/7/2 = 50
      expect(lots[0].qtyTotal).toBe(50);
      expect(lots[0].sizes).toEqual([
        { size: "S", quantity: 5 },
        { size: "M", quantity: 18 },
        { size: "L", quantity: 18 },
        { size: "XL", quantity: 7 },
        { size: "XXL", quantity: 2 },
      ]);
      expect(lots[1].qtyTotal).toBe(50);
      expect(lots[1].sizes).toEqual(lots[0].sizes);

      // C dan D: 5/17/17/8/3 = 50
      expect(lots[2].qtyTotal).toBe(50);
      expect(lots[2].sizes).toEqual([
        { size: "S", quantity: 5 },
        { size: "M", quantity: 17 },
        { size: "L", quantity: 17 },
        { size: "XL", quantity: 8 },
        { size: "XXL", quantity: 3 },
      ]);
      expect(lots[3].qtyTotal).toBe(50);
      expect(lots[3].sizes).toEqual(lots[2].sizes);
    });

    it("membagi menjadi 2 lot dengan total per ukuran dan total keseluruhan terjaga", () => {
      const sizes = [
        { size: "M", quantity: 41 },
        { size: "L", quantity: 40 },
      ];
      const lots = splitIntoLots(sizes, 2);
      expect(lots).toHaveLength(2);
      expect(lots[0].qtyTotal + lots[1].qtyTotal).toBe(81);
      expect(Math.abs(lots[0].qtyTotal - lots[1].qtyTotal)).toBeLessThanOrEqual(
        1
      );
    });

    it("menangani jumlah yang tidak habis dibagi tanpa pecahan", () => {
      const sizes = [
        { size: "S", quantity: 10 },
        { size: "M", quantity: 53 },
        { size: "L", quantity: 40 },
      ];
      const lots = splitIntoLots(sizes, 3);
      expect(lots).toHaveLength(3);

      const totalAll = lots.reduce((sum, l) => sum + l.qtyTotal, 0);
      expect(totalAll).toBe(103);

      for (const lot of lots) {
        for (const s of lot.sizes) {
          expect(Number.isInteger(s.quantity)).toBe(true);
          expect(s.quantity).toBeGreaterThanOrEqual(0);
        }
      }

      const sumS = lots.reduce(
        (sum, l) => sum + (l.sizes.find((x) => x.size === "S")?.quantity ?? 0),
        0
      );
      const sumM = lots.reduce(
        (sum, l) => sum + (l.sizes.find((x) => x.size === "M")?.quantity ?? 0),
        0
      );
      const sumL = lots.reduce(
        (sum, l) => sum + (l.sizes.find((x) => x.size === "L")?.quantity ?? 0),
        0
      );
      expect(sumS).toBe(10);
      expect(sumM).toBe(53);
      expect(sumL).toBe(40);
    });
  });

  describe("validateLotAllocation R-08..R-12 (PBI-141)", () => {
    const validInput: LotAllocationInput = {
      allocationMode: "LOT",
      totalItemQuantity: 200,
      maxLotsPerUmkm: 1,
      materialConsistencyRule: "SATU_SUMBER",
      referenceStandard: {
        goldenSampleType: "TECH_PACK_AND_SAMPLE",
        dimensionTolerance: "±1 cm",
        colorReference: "KTC-140-NVY",
        aqlStandard: "2.5",
      },
      pricePolicy: "PAY_AS_BID",
      lots: [
        { name: "A", qtyTotal: 50 },
        { name: "B", qtyTotal: 50 },
        { name: "C", qtyTotal: 50 },
        { name: "D", qtyTotal: 50 },
      ],
    };

    it("lolos untuk konfigurasi RFQ-0008 yang valid", () => {
      const res = validateLotAllocation(validInput);
      expect(res.isValid).toBe(true);
      expect(res.errors).toHaveLength(0);
    });

    it("menolak jumlah lot di luar batas konfigurasi (1 atau 5 lot)", () => {
      const oneLot = validateLotAllocation({
        ...validInput,
        totalItemQuantity: 50,
        lots: [{ name: "A", qtyTotal: 50 }],
      });
      expect(oneLot.isValid).toBe(false);
      expect(oneLot.errors.some((e) => e.includes("R-08"))).toBe(true);

      const fiveLots = validateLotAllocation({
        ...validInput,
        totalItemQuantity: 250,
        lots: [
          { name: "A", qtyTotal: 50 },
          { name: "B", qtyTotal: 50 },
          { name: "C", qtyTotal: 50 },
          { name: "D", qtyTotal: 50 },
          { name: "E", qtyTotal: 50 },
        ],
      });
      expect(fiveLots.isValid).toBe(false);
      expect(fiveLots.errors.some((e) => e.includes("R-08"))).toBe(true);
    });

    it("menolak lot yang melanggar qty minimum lot (R-08)", () => {
      const res = validateLotAllocation({
        ...validInput,
        totalItemQuantity: 65,
        lots: [
          { name: "A", qtyTotal: 50 },
          { name: "B", qtyTotal: 15 },
        ],
      });
      expect(res.isValid).toBe(false);
      expect(res.errors.some((e) => e.includes("minimum"))).toBe(true);
    });

    it("menolak maks_lot_per_umkm yang tidak valid", () => {
      const res = validateLotAllocation({
        ...validInput,
        maxLotsPerUmkm: 0,
      });
      expect(res.isValid).toBe(false);

      const resOver = validateLotAllocation({
        ...validInput,
        maxLotsPerUmkm: 5,
      });
      expect(resOver.isValid).toBe(false);
    });

    it("menolak mode LOT tanpa aturan konsistensi bahan atau standar acuan (R-10)", () => {
      const res = validateLotAllocation({
        ...validInput,
        materialConsistencyRule: undefined,
        referenceStandard: undefined,
      });
      expect(res.isValid).toBe(false);
      expect(res.errors.some((e) => e.includes("R-10"))).toBe(true);
    });

    it("menampilkan saran (bukan error) bila qty bisa dipenuhi satu UMKM", () => {
      const res = validateLotAllocation({
        ...validInput,
        canBeFulfilledBySingleUmkm: true,
      });
      expect(res.isValid).toBe(true);
      expect(res.warnings).toContain(
        "Qty ini bisa dipenuhi satu UMKM. Membagi lot menambah risiko ketidakseragaman dan koordinasi."
      );
    });
  });
});
