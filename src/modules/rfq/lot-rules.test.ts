import { describe, it, expect } from "vitest";
import {
  splitIntoLots,
  splitIntoLotsProportional,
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

  describe("splitIntoLotsProportional", () => {
    const sizes = [
      { size: "S", quantity: 20 },
      { size: "M", quantity: 70 },
      { size: "L", quantity: 70 },
      { size: "XL", quantity: 30 },
      { size: "XXL", quantity: 10 },
    ]; // total 200

    it("total per ukuran tetap sama dengan input (invarian R-02)", () => {
      const lots = splitIntoLotsProportional(sizes, 4);
      expect(lots).toHaveLength(4);

      for (const s of sizes) {
        const sum = lots.reduce(
          (acc, lot) =>
            acc + (lot.sizes.find((x) => x.size === s.size)?.quantity ?? 0),
          0
        );
        expect(sum).toBe(s.quantity);
      }
    });

    it("sisa pembagian dialokasikan ke lot awal (lot awal dapat ceil, lot akhir floor)", () => {
      const lots = splitIntoLotsProportional(sizes, 4);
      // M = 70 -> 17/17/18/18 tidak boleh; aturan sisa ke lot awal: 18/18/17/17
      const m = lots.map(
        (lot) => lot.sizes.find((x) => x.size === "M")!.quantity
      );
      expect(m).toEqual([18, 18, 17, 17]);
      // L juga 70 -> pola sama
      const l = lots.map(
        (lot) => lot.sizes.find((x) => x.size === "L")!.quantity
      );
      expect(l).toEqual([18, 18, 17, 17]);
      // XXL = 10 -> 3/3/2/2
      const xxl = lots.map(
        (lot) => lot.sizes.find((x) => x.size === "XXL")!.quantity
      );
      expect(xxl).toEqual([3, 3, 2, 2]);
    });

    it("tidak menghasilkan qty pecahan atau negatif", () => {
      const lots = splitIntoLotsProportional(sizes, 3);
      for (const lot of lots) {
        for (const s of lot.sizes) {
          expect(Number.isInteger(s.quantity)).toBe(true);
          expect(s.quantity).toBeGreaterThanOrEqual(0);
        }
        expect(Number.isInteger(lot.qtyTotal)).toBe(true);
      }
    });

    it("lotCount 1 mengembalikan satu lot berisi seluruh qty", () => {
      const lots = splitIntoLotsProportional(sizes, 1);
      expect(lots).toHaveLength(1);
      expect(lots[0].qtyTotal).toBe(200);
    });

    it("lotCount melebihi qty suatu ukuran dialokasikan tanpa qty negatif", () => {
      const few = [{ size: "S", quantity: 2 }];
      const lots = splitIntoLotsProportional(few, 4);
      const sum = lots.reduce((acc, l) => acc + l.qtyTotal, 0);
      expect(sum).toBe(2);
      for (const lot of lots) {
        for (const s of lot.sizes) expect(s.quantity).toBeGreaterThanOrEqual(0);
      }
    });

    it("lotCount < 1 melempar error", () => {
      expect(() => splitIntoLotsProportional(sizes, 0)).toThrow();
    });
  });
});
