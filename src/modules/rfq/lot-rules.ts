/**
 * Aturan Alokasi Lot & Standar Acuan Bersama (Spec 7.3.3, R-08..R-12)
 * PBI-140 & PBI-141
 */

import type { RfqAllocationMode, RfqItemSizeInput } from "./rules";

export type MaterialConsistencyRule =
  "DISEDIAKAN_PEMBELI" | "SATU_SUMBER" | "BEBAS_DENGAN_TOLERANSI";

export type LotPricePolicy = "PAY_AS_BID" | "HARGA_DISAMAKAN";

export interface ReferenceStandard {
  goldenSampleType:
    "TECH_PACK_LOCKED" | "PHYSICAL_SAMPLE" | "TECH_PACK_AND_SAMPLE";
  dimensionTolerance: string;
  colorReference: string;
  aqlStandard?: string;
}

export interface LotSplitResult {
  name: string;
  qtyTotal: number;
  sizes: RfqItemSizeInput[];
}

export interface LotAllocationConfig {
  minLots: number;
  maxLots: number;
  qtyMinLot: number;
}

export const DEFAULT_LOT_CONFIG: LotAllocationConfig = {
  minLots: 2,
  maxLots: 4,
  qtyMinLot: 20,
};

export interface LotAllocationInput {
  allocationMode: RfqAllocationMode;
  totalItemQuantity: number;
  maxLotsPerUmkm: number;
  materialConsistencyRule?: MaterialConsistencyRule | null;
  referenceStandard?: Partial<ReferenceStandard> | null;
  pricePolicy?: LotPricePolicy | null;
  lots: Array<{ name: string; qtyTotal: number; sizes?: RfqItemSizeInput[] }>;
  canBeFulfilledBySingleUmkm?: boolean;
}

export interface LotValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

const LOT_NAMES = ["A", "B", "C", "D", "E", "F"];

/**
 * Membagi rincian ukuran menjadi `lotCount` lot secara proporsional tanpa pecahan,
 * menjaga total per ukuran dan menyeimbangkan total qty antar lot.
 */
export function splitIntoLots(
  sizes: RfqItemSizeInput[],
  lotCount: number
): LotSplitResult[] {
  if (lotCount < 1) {
    throw new Error("Jumlah lot minimal 1");
  }

  const lots: LotSplitResult[] = Array.from({ length: lotCount }, (_, idx) => ({
    name: LOT_NAMES[idx] ?? `Lot-${idx + 1}`,
    qtyTotal: 0,
    sizes: [],
  }));

  for (const itemSize of sizes) {
    const base = Math.floor(itemSize.quantity / lotCount);
    const remainder = itemSize.quantity % lotCount;

    const allocations = new Array<number>(lotCount).fill(base);

    if (remainder > 0) {
      // Berikan sisa ke lot dengan qtyTotal terkecil agar total tiap lot seimbang
      const indicesByTotal = lots
        .map((lot, idx) => ({ idx, total: lot.qtyTotal }))
        .sort((a, b) => a.total - b.total || a.idx - b.idx);

      for (let r = 0; r < remainder; r++) {
        allocations[indicesByTotal[r].idx] += 1;
      }
    }

    for (let i = 0; i < lotCount; i++) {
      lots[i].sizes.push({ size: itemSize.size, quantity: allocations[i] });
      lots[i].qtyTotal += allocations[i];
    }
  }

  return lots;
}

/**
 * Validasi aturan R-08 s.d. R-12 untuk mode alokasi LOT.
 */
export function validateLotAllocation(
  input: LotAllocationInput,
  config: LotAllocationConfig = DEFAULT_LOT_CONFIG
): LotValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (input.allocationMode !== "LOT") {
    return { isValid: true, errors, warnings };
  }

  // R-08: Batas jumlah lot (2-4)
  if (
    input.lots.length < config.minLots ||
    input.lots.length > config.maxLots
  ) {
    errors.push(
      `Jumlah lot harus antara ${config.minLots} sampai ${config.maxLots} lot (R-08)`
    );
  }

  // R-08: Qty minimum per lot
  for (const lot of input.lots) {
    if (lot.qtyTotal < config.qtyMinLot) {
      errors.push(
        `Lot ${lot.name} (${lot.qtyTotal} pcs) kurang dari qty minimum lot ${config.qtyMinLot} pcs (R-08)`
      );
    }
  }

  // R-02: Jumlah seluruh lot harus sama dengan total item
  const sumLots = input.lots.reduce((sum, l) => sum + l.qtyTotal, 0);
  if (sumLots !== input.totalItemQuantity) {
    errors.push(
      `Total seluruh lot (${sumLots} pcs) harus sama dengan total item (${input.totalItemQuantity} pcs) (R-02)`
    );
  }

  // Validasi maks_lot_per_umkm
  if (
    input.maxLotsPerUmkm < 1 ||
    input.maxLotsPerUmkm > Math.max(1, input.lots.length)
  ) {
    errors.push(
      `Maksimal lot per UMKM harus antara 1 sampai ${Math.max(1, input.lots.length)}`
    );
  }

  // R-10: Mode LOT mewajibkan aturan konsistensi bahan dan standar acuan terisi
  if (!input.materialConsistencyRule) {
    errors.push("Aturan konsistensi bahan wajib diisi pada mode LOT (R-10)");
  } else if (input.materialConsistencyRule === "BEBAS_DENGAN_TOLERANSI") {
    warnings.push(
      "Sumber bahan bebas dengan toleransi berisiko menimbulkan variasi warna/gsm antar-lot."
    );
  }

  const ref = input.referenceStandard;
  if (
    !ref ||
    !ref.goldenSampleType ||
    !ref.dimensionTolerance?.trim() ||
    !ref.colorReference?.trim()
  ) {
    errors.push(
      "Standar acuan bersama (golden sample/tech pack terkunci, toleransi dimensi, dan acuan warna) wajib diisi pada mode LOT (R-10)"
    );
  }

  // Saran bila qty masih bisa dipenuhi satu UMKM (bukan larangan)
  if (input.canBeFulfilledBySingleUmkm) {
    warnings.push(
      "Qty ini bisa dipenuhi satu UMKM. Membagi lot menambah risiko ketidakseragaman dan koordinasi."
    );
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}
