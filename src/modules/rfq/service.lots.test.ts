import { describe, it, expect, vi, beforeEach } from "vitest";
import { createDraftRfq } from "./service";
import * as repo from "./repo";
import { createOrUpdateRfqSchema } from "./schema";

vi.mock("./repo");
vi.mock("@/modules/audit/service");

const basePayload = {
  title: "Pengadaan Seragam Karyawan 2027",
  categoryType: "SERAGAM" as const,
  visibility: "TERBUKA" as const,
  allocationMode: "LOT" as const,
  maxLotsPerUmkm: 2,
  materialConsistencyRule: "SATU_SUMBER",
  needSample: false,
  quotationDeadline: "2027-02-01T23:59:59Z",
  targetDeliveryDate: "2027-03-01T23:59:59Z",
  deliveryLocation: "Bandung",
  staggeredDelivery: false,
  hideBudget: false,
  items: [
    {
      name: "Kemeja flanel",
      fabricType: "Cotton Twill",
      color: "Navy",
      materialProvidedByBuyer: false,
      decorationType: "TIDAK_ADA",
      quantityTolerancePercent: 3,
      dimensionTolerance: "±1 cm",
      aqlStandard: "AQL 2.5",
      needLabTest: false,
      totalQuantity: 200,
      sizes: [
        { size: "S", quantity: 20 },
        { size: "M", quantity: 70 },
        { size: "L", quantity: 70 },
        { size: "XL", quantity: 30 },
        { size: "XXL", quantity: 10 },
      ],
    },
  ],
};

const fourLots = [
  {
    name: "A",
    qtyTotal: 50,
    sizes: [
      { size: "S", quantity: 5 },
      { size: "M", quantity: 18 },
      { size: "L", quantity: 18 },
      { size: "XL", quantity: 7 },
      { size: "XXL", quantity: 2 },
    ],
  },
  {
    name: "B",
    qtyTotal: 50,
    sizes: [
      { size: "S", quantity: 5 },
      { size: "M", quantity: 18 },
      { size: "L", quantity: 18 },
      { size: "XL", quantity: 7 },
      { size: "XXL", quantity: 2 },
    ],
  },
  {
    name: "C",
    qtyTotal: 50,
    sizes: [
      { size: "S", quantity: 5 },
      { size: "M", quantity: 17 },
      { size: "L", quantity: 17 },
      { size: "XL", quantity: 8 },
      { size: "XXL", quantity: 3 },
    ],
  },
  {
    name: "D",
    qtyTotal: 50,
    sizes: [
      { size: "S", quantity: 5 },
      { size: "M", quantity: 17 },
      { size: "L", quantity: 17 },
      { size: "XL", quantity: 8 },
      { size: "XXL", quantity: 3 },
    ],
  },
];

describe("PBI-142: persistensi lot saat create RFQ", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(repo.getNextRfqNumber).mockResolvedValue("RFQ-0008");
    vi.mocked(repo.createRfqWithItems).mockResolvedValue({
      id: "rfq-1",
      rfqNumber: "RFQ-0008",
      title: "Pengadaan Seragam Karyawan 2027",
      items: [],
      lots: [],
    } as never);
  });

  it("RFQ LOT tersimpan dengan 4 lot sesuai yang diedit user", async () => {
    const payload = createOrUpdateRfqSchema.parse({
      ...basePayload,
      lots: fourLots,
    });

    await createDraftRfq(payload, "org-industri", "user-1");

    expect(repo.createRfqWithItems).toHaveBeenCalledTimes(1);
    const arg = vi.mocked(repo.createRfqWithItems).mock.calls[0][0];
    expect(arg.lots).toHaveLength(4);
    expect(arg.lots?.map((l) => l.name)).toEqual(["A", "B", "C", "D"]);
    expect(arg.lots?.[0].sizes).toEqual(fourLots[0].sizes);
    // Invarian R-02: jumlah seluruh lot = total item
    expect(arg.lots?.reduce((sum, l) => sum + l.qtyTotal, 0)).toBe(
      basePayload.items[0].totalQuantity
    );
  });

  it("RFQ TUNGGAL tidak meneruskan lot", async () => {
    const payload = createOrUpdateRfqSchema.parse({
      ...basePayload,
      allocationMode: "TUNGGAL",
      lots: [],
    });

    await createDraftRfq(payload, "org-industri", "user-1");

    const arg = vi.mocked(repo.createRfqWithItems).mock.calls[0][0];
    // Wizard mengirim lots: [] untuk TUNGGAL, jadi service meneruskan [].
    // Guard bisnis (tolak saat TUNGGAL) diperiksa di test berikut.
    expect(arg.lots).toEqual([]);
  });

  it("schema menolak lot tanpa rincian ukuran", () => {
    expect(() =>
      createOrUpdateRfqSchema.parse({
        ...basePayload,
        lots: [{ name: "A", qtyTotal: 50, sizes: [] }],
      })
    ).toThrow();
  });

  it("schema menolak lots terisi saat allocationMode TUNGGAL", () => {
    expect(() =>
      createOrUpdateRfqSchema.parse({
        ...basePayload,
        allocationMode: "TUNGGAL",
        lots: fourLots,
      })
    ).toThrow(/TUNGGAL/i);
  });
});
