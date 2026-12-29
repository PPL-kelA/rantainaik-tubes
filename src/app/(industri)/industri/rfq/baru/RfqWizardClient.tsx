"use client";

import { useState } from "react";
import {
  splitIntoLots,
  splitIntoLotsProportional,
  validateLotAllocation,
  type LotSplitResult,
  type MaterialConsistencyRule,
  type LotPricePolicy,
  type ReferenceStandard,
} from "@/modules/rfq/lot-rules";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Save,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { createDraftRfqAction, publishRfqAction } from "@/modules/rfq/actions";
import { RfqCategoryType } from "@/modules/rfq/rules";

export interface WizardItemSize {
  size: string;
  quantity: number;
}

export interface WizardItem {
  name: string;
  fabricType: string;
  gsmMin?: number | null;
  gsmMax?: number | null;
  color: string;
  materialProvidedByBuyer: boolean;
  referencePhotoUrl?: string;
  techPackUrl?: string;
  constructionNotes?: string;
  decorationType: string;
  decorationPlacement?: string;
  labelPackingNotes?: string;
  quantityTolerancePercent: number;
  dimensionTolerance: string;
  aqlStandard: string;
  needLabTest: boolean;
  totalQuantity: number;
  sizes: WizardItemSize[];
}

export interface InitialRfqData {
  sourceRfqNumber: string;
  categoryType: RfqCategoryType;
  title: string;
  contextDescription: string;
  visibility: "TERBUKA" | "UNDANGAN";
  allocationMode: "TUNGGAL" | "LOT";
  maxLotsPerUmkm: number;
  materialConsistencyRule: MaterialConsistencyRule;
  goldenSampleType: ReferenceStandard["goldenSampleType"];
  dimensionTolerance: string;
  colorReference: string;
  aqlStandard: string;
  pricePolicy: LotPricePolicy;
  allowBackupLot: boolean;
  needSample: boolean;
  sampleCostBearer: string;
  sampleCount: number;
  sampleDeadlineDays: number;
  qaDeadline: string;
  quotationDeadline: string;
  targetDeliveryDate: string;
  deliveryLocation: string;
  stage1Percent: number;
  indicativeBudget: string;
  evalWeights: {
    price: number;
    compliance: number;
    timeline: number;
    reputation: number;
  };
  items: WizardItem[];
  lots: LotSplitResult[];
}

interface WizardProps {
  userOrgId: string;
  userName: string;
  defaultVisibility?: "TERBUKA" | "UNDANGAN";
  initialRfq?: InitialRfqData;
}

export function RfqWizardClient({
  userName,
  defaultVisibility = "TERBUKA",
  initialRfq,
}: Partial<WizardProps>) {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 10;

  // Form State
  const [categoryType, setCategoryType] = useState<RfqCategoryType>(
    initialRfq?.categoryType ?? "SERAGAM"
  );
  const [title, setTitle] = useState(initialRfq?.title ?? "");
  const [contextDescription, setContextDescription] = useState(
    initialRfq?.contextDescription ?? ""
  );
  const [visibility, setVisibility] = useState<"TERBUKA" | "UNDANGAN">(
    initialRfq?.visibility ?? defaultVisibility
  );

  // Step 3: Items
  const [items, setItems] = useState<WizardItem[]>(
    () =>
      initialRfq?.items ?? [
        {
          name: "Kemeja Kerja Kantor Lengan Panjang",
          fabricType: "Katun TC 140 gsm",
          gsmMin: 135,
          gsmMax: 145,
          color: "Biru Navy",
          materialProvidedByBuyer: false,
          referencePhotoUrl:
            "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=600",
          techPackUrl: "",
          constructionNotes: "Kerah tegak formal, saku bobok kiri.",
          decorationType: "BORDIR",
          decorationPlacement: "Dada Kiri",
          labelPackingNotes: "Packing per nama karyawan dengan hangtag.",
          quantityTolerancePercent: 3.0,
          dimensionTolerance: "±1 cm",
          aqlStandard: "AQL 2.5",
          needLabTest: true,
          totalQuantity: 200,
          sizes: [
            { size: "S", quantity: 20 },
            { size: "M", quantity: 70 },
            { size: "L", quantity: 70 },
            { size: "XL", quantity: 30 },
            { size: "XXL", quantity: 10 },
          ],
        },
      ]
  );

  // Step 4: Alokasi
  const [allocationMode, setAllocationMode] = useState<"TUNGGAL" | "LOT">(
    initialRfq?.allocationMode ?? "TUNGGAL"
  );
  const [lotCount, setLotCount] = useState<number>(
    initialRfq?.lots.length ? initialRfq.lots.length : 4
  );
  const [lots, setLots] = useState<LotSplitResult[]>(initialRfq?.lots ?? []);
  const [maxLotsPerUmkm, setMaxLotsPerUmkm] = useState<number>(
    initialRfq?.maxLotsPerUmkm ?? 1
  );
  const [materialConsistencyRule, setMaterialConsistencyRule] =
    useState<MaterialConsistencyRule>(
      initialRfq?.materialConsistencyRule ?? "SATU_SUMBER"
    );
  const [goldenSampleType, setGoldenSampleType] = useState<
    ReferenceStandard["goldenSampleType"]
  >(initialRfq?.goldenSampleType ?? "TECH_PACK_AND_SAMPLE");
  const [dimensionTolerance, setDimensionTolerance] = useState(
    initialRfq?.dimensionTolerance ?? "±1 cm"
  );
  const [colorReference, setColorReference] = useState(
    initialRfq?.colorReference ?? "KTC-140-NVY"
  );
  const [aqlStandard, setAqlStandard] = useState(
    initialRfq?.aqlStandard ?? "2.5"
  );
  const [pricePolicy, setPricePolicy] = useState<LotPricePolicy>(
    initialRfq?.pricePolicy ?? "PAY_AS_BID"
  );
  const [allowBackupLot, setAllowBackupLot] = useState(
    initialRfq?.allowBackupLot ?? true
  );

  const [customSizeInputs, setCustomSizeInputs] = useState<
    Record<number, string>
  >({});

  const handleAutoSplitLots = (
    count: number,
    mode: "rata" | "proporsi" = "rata"
  ) => {
    if (items.length === 0) return;
    setLotCount(count);
    const lotNames = ["A", "B", "C", "D"];
    const merged: LotSplitResult[] = Array.from(
      { length: count },
      (_, idx) => ({
        name: lotNames[idx] ?? `Lot-${idx + 1}`,
        qtyTotal: 0,
        sizes: [],
      })
    );

    items.forEach((item, itemIndex) => {
      const split =
        mode === "proporsi"
          ? splitIntoLotsProportional(item.sizes, count)
          : splitIntoLots(item.sizes, count);
      split.forEach((lotSlice, lotIdx) => {
        for (const s of lotSlice.sizes) {
          merged[lotIdx].sizes.push({
            itemIndex,
            size: s.size,
            quantity: s.quantity,
          });
        }
        merged[lotIdx].qtyTotal += lotSlice.qtyTotal;
      });
    });

    setLots(merged);
  };

  const handleLotCellChange = (
    lotIdx: number,
    itemIndex: number,
    sizeName: string,
    newQty: number
  ) => {
    setLots((prev) =>
      prev.map((lot, idx) => {
        if (idx !== lotIdx) return lot;
        const updatedSizes = lot.sizes.map((s) =>
          (s.itemIndex ?? 0) === itemIndex && s.size === sizeName
            ? { ...s, quantity: Math.max(0, newQty) }
            : s
        );
        return {
          ...lot,
          sizes: updatedSizes,
          qtyTotal: updatedSizes.reduce((sum, s) => sum + s.quantity, 0),
        };
      })
    );
  };

  // Step 5: Syarat
  const [needNib, setNeedNib] = useState(true);
  const [needLabTestReq, setNeedLabTestReq] = useState(true);
  const [needCorporateExp, setNeedCorporateExp] = useState(false);

  // Step 6: Sampel
  const [needSample, setNeedSample] = useState(initialRfq?.needSample ?? true);
  const [sampleCostBearer, setSampleCostBearer] = useState(
    initialRfq?.sampleCostBearer ?? "DIKREDITKAN"
  );
  const [sampleCount, setSampleCount] = useState(initialRfq?.sampleCount ?? 1);
  const [sampleDeadlineDays, setSampleDeadlineDays] = useState(
    initialRfq?.sampleDeadlineDays ?? 7
  );

  // Step 7: Jadwal & Lokasi (Lazy initializer untuk memenuhi react-hooks/purity)
  const [qaDeadline, setQaDeadline] = useState(() => {
    return (
      initialRfq?.qaDeadline ||
      new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0]
    );
  });
  const [quotationDeadline, setQuotationDeadline] = useState(() => {
    return (
      initialRfq?.quotationDeadline ||
      new Date(Date.now() + 22 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0]
    );
  });
  const [targetDeliveryDate, setTargetDeliveryDate] = useState(() => {
    return (
      initialRfq?.targetDeliveryDate ||
      new Date(Date.now() + 75 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0]
    );
  });
  const [deliveryLocation, setDeliveryLocation] = useState(
    initialRfq?.deliveryLocation ??
      "Gudang Pusat Logistik, Daan Mogot, Tangerang"
  );

  // Step 8: Komersial & Pembayaran
  const [stage1Percent, setStage1Percent] = useState<number>(
    initialRfq?.stage1Percent ?? 30
  );
  const stage2Percent = 100 - stage1Percent;
  const [indicativeBudget, setIndicativeBudget] = useState(
    initialRfq?.indicativeBudget ?? "35000000"
  );
  const hideBudget = false;

  // Step 9: Bobot Evaluasi
  const [evalWeights, setEvalWeights] = useState(
    initialRfq?.evalWeights ?? {
      price: 35,
      compliance: 25,
      timeline: 20,
      reputation: 20,
    }
  );

  // UI state
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successDraftNumber, setSuccessDraftNumber] = useState<string | null>(
    null
  );

  const handleAddItem = () => {
    setItems([
      ...items,
      {
        name: "Rompi Operasional Staff",
        fabricType: "Drill 240 gsm",
        gsmMin: 230,
        gsmMax: 250,
        color: "Abu-abu",
        materialProvidedByBuyer: false,
        referencePhotoUrl:
          "https://images.unsplash.com/photo-1578932750294-f5075e85f44a?w=600",
        techPackUrl: "",
        constructionNotes: "Lapisan furing parasut, resleting vislon.",
        decorationType: "SABLON",
        decorationPlacement: "Punggung",
        labelPackingNotes: "Packing polybag per lusin.",
        quantityTolerancePercent: 3.0,
        dimensionTolerance: "±1.5 cm",
        aqlStandard: "AQL 2.5",
        needLabTest: false,
        totalQuantity: 100,
        sizes: [
          { size: "M", quantity: 40 },
          { size: "L", quantity: 40 },
          { size: "XL", quantity: 20 },
        ],
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, idx) => idx !== index));
  };

  const handleUpdateItemSize = (
    itemIdx: number,
    sizeIdx: number,
    val: number
  ) => {
    const updated = [...items];
    updated[itemIdx].sizes[sizeIdx].quantity = Math.max(0, val);
    // Auto kalkulasi total
    const sum = updated[itemIdx].sizes.reduce(
      (s: number, cur: WizardItemSize) => s + cur.quantity,
      0
    );
    updated[itemIdx].totalQuantity = sum;
    setItems(updated);
  };

  const handleAddItemSize = (itemIdx: number, rawLabel: string) => {
    const label = rawLabel.trim();
    if (!label) return;
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== itemIdx) return it;
        if (
          it.sizes.some((s) => s.size.toLowerCase() === label.toLowerCase())
        ) {
          return it;
        }
        const nextSizes = [...it.sizes, { size: label, quantity: 0 }];
        return {
          ...it,
          sizes: nextSizes,
          totalQuantity: nextSizes.reduce((s, cur) => s + cur.quantity, 0),
        };
      })
    );
    setCustomSizeInputs((prev) => ({ ...prev, [itemIdx]: "" }));
  };

  const handleRemoveItemSize = (itemIdx: number, sizeIdx: number) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== itemIdx || it.sizes.length <= 1) return it;
        const nextSizes = it.sizes.filter((_, i) => i !== sizeIdx);
        return {
          ...it,
          sizes: nextSizes,
          totalQuantity: nextSizes.reduce((s, cur) => s + cur.quantity, 0),
        };
      })
    );
  };

  const handleApplySizePreset = (
    itemIdx: number,
    preset: "ALL_SIZE" | "M_XL" | "APPAREL"
  ) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== itemIdx) return it;
        const currentTotal = it.totalQuantity || 50;
        let nextSizes: WizardItemSize[];
        if (preset === "ALL_SIZE") {
          nextSizes = [{ size: "All Size", quantity: currentTotal }];
        } else if (preset === "M_XL") {
          const base = Math.floor(currentTotal / 3);
          nextSizes = [
            { size: "M", quantity: base },
            { size: "L", quantity: base },
            { size: "XL", quantity: currentTotal - base * 2 },
          ];
        } else {
          const base = Math.floor(currentTotal / 5);
          nextSizes = [
            { size: "S", quantity: base },
            { size: "M", quantity: base },
            { size: "L", quantity: base },
            { size: "XL", quantity: base },
            { size: "XXL", quantity: currentTotal - base * 4 },
          ];
        }
        return {
          ...it,
          sizes: nextSizes,
          totalQuantity: nextSizes.reduce((s, cur) => s + cur.quantity, 0),
        };
      })
    );
  };

  const buildPayload = () => {
    const requirements = [];
    if (needNib) {
      requirements.push({
        type: "LEGALITAS" as const,
        description: "Nomor Induk Berusaha (NIB) terverifikasi OSS",
        isMandatory: true,
      });
    }
    if (needLabTestReq) {
      requirements.push({
        type: "MUTU" as const,
        description: "Hasil uji lab kain (luntur warna & susut)",
        isMandatory: true,
      });
    }
    if (needCorporateExp) {
      requirements.push({
        type: "PENGALAMAN" as const,
        description: "Pengalaman pengerjaan seragam korporasi minimal 1 proyek",
        isMandatory: false,
      });
    }

    return {
      title: title || "Pengadaan Tekstil Tanpa Judul",
      categoryType,
      visibility,
      contextDescription,
      allocationMode,
      maxLotsPerUmkm: allocationMode === "LOT" ? maxLotsPerUmkm : 1,
      materialConsistencyRule:
        allocationMode === "LOT" ? materialConsistencyRule : null,
      referenceStandard:
        allocationMode === "LOT"
          ? {
              goldenSampleType,
              dimensionTolerance,
              colorReference,
              aqlStandard,
            }
          : null,
      pricePolicy: allocationMode === "LOT" ? pricePolicy : null,
      allowBackupLot: allocationMode === "LOT" ? allowBackupLot : false,
      lots: allocationMode === "LOT" ? lots : [],
      needSample,
      sampleCostBearer,
      sampleCount,
      sampleDeadlineDays,
      qaDeadline: qaDeadline ? `${qaDeadline}T23:59:59Z` : null,
      quotationDeadline: `${quotationDeadline}T23:59:59Z`,
      targetDeliveryDate: `${targetDeliveryDate}T23:59:59Z`,
      deliveryLocation,
      releaseTerms: { stage1Percent, stage2Percent },
      indicativeBudget: indicativeBudget ? Number(indicativeBudget) : null,
      hideBudget,
      evaluationWeights: evalWeights,
      items,
      requirements,
      invitedOrgIds: [],
    };
  };

  const handleSaveDraft = async () => {
    setErrorMsg(null);
    setSavingDraft(true);
    const payload = buildPayload();
    const res = await createDraftRfqAction(payload);
    setSavingDraft(false);

    if (res.success) {
      setSuccessDraftNumber(res.rfqNumber || null);
    } else {
      setErrorMsg(res.error || "Gagal menyimpan draft RFQ");
    }
  };

  const handlePublish = async () => {
    setErrorMsg(null);
    setPublishing(true);

    // 1. Simpan draft terlebih dahulu untuk mendapatkan ID
    const payload = buildPayload();
    const draftRes = await createDraftRfqAction(payload);

    if (!draftRes.success || !draftRes.rfqId) {
      setPublishing(false);
      setErrorMsg(
        draftRes.error || "Gagal menyimpan data RFQ sebelum penerbitan"
      );
      return;
    }

    // 2. Terbitkan
    const pubRes = await publishRfqAction(draftRes.rfqId);
    setPublishing(false);

    if (pubRes.success) {
      router.push(`/industri?success=published&rfq=${pubRes.rfqNumber}`);
    } else {
      setErrorMsg(pubRes.error || "Gagal menerbitkan RFQ");
    }
  };

  const handleNext = () => {
    setErrorMsg(null);
    if (currentStep === 1 && !title) {
      // Auto set default title jika kosong
      setTitle(`Pengadaan ${categoryType} 2027`);
    }
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrev = () => {
    setErrorMsg(null);
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const stepTitles = [
    "Jenis Kebutuhan",
    "Informasi Dasar",
    "Item & Spesifikasi",
    "Alokasi Pemenang",
    "Persyaratan",
    "Ketentuan Sampel",
    "Jadwal & Pengiriman",
    "Komersial & Escrow",
    "Bobot Evaluasi",
    "Tinjau & Terbitkan",
  ];

  return (
    <div className="w-full space-y-0 divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      {/* 1. Header & Progress Compartment */}
      <div className="p-6 sm:p-8 space-y-4">
        {/* Breadcrumb & Header */}
        <div className="space-y-2">
          <Link
            href="/industri"
            className="inline-flex items-center gap-1.5 text-xs text-[#5B6475] hover:text-[#0E1422] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Dashboard Industri
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h1 className="font-heading text-xl sm:text-2xl font-semibold tracking-tight text-[#0E1422]">
              Buat RFQ Baru {userName ? `· ${userName}` : ""}
            </h1>
            <span className="font-mono text-xs font-semibold text-[#2862E0] bg-[#EFF4FE] px-2.5 py-1 rounded-[2px] self-start sm:self-auto">
              Langkah {currentStep} dari {totalSteps}:{" "}
              {stepTitles[currentStep - 1]}
            </span>
          </div>
        </div>

        {/* Progress Bar (Strictly No Pill) */}
        <div className="h-2 w-full rounded-[2px] bg-[#E5E7EB] overflow-hidden">
          <div
            className="h-full bg-[#2862E0] transition-all duration-300 rounded-[2px]"
            style={{ width: `${(currentStep / totalSteps) * 100}%` }}
          />
        </div>

        {initialRfq && (
          <div className="rounded-[4px] border border-[#2862E0]/25 bg-[#EFF4FE] px-4 py-3 text-xs text-[#1E40AF]">
            Seluruh field sudah disalin dari{" "}
            <strong className="font-mono">{initialRfq.sourceRfqNumber}</strong>{" "}
            dengan mode visibilitas{" "}
            <strong className="font-mono">{visibility}</strong>. Silakan ubah
            hanya bagian yang dinegosiasikan lalu terbitkan RFQ baru.
          </div>
        )}

        {/* Notifikasi Error / Sukses */}
        {errorMsg && (
          <div className="rounded-[4px] bg-[#FEE2E2] p-4 text-xs text-[#B91C1C] flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Periksa Kembali Data Anda:</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}

        {successDraftNumber && (
          <div className="rounded-[4px] bg-[#DCFCE7] p-4 text-xs text-[#15803D] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Draft <strong>{successDraftNumber}</strong> berhasil disimpan!
              </span>
            </div>
            <Link
              href="/industri"
              className="font-semibold underline hover:text-[#166534]"
            >
              Lihat di Daftar Draft
            </Link>
          </div>
        )}
      </div>

      {/* 2. Step Form Compartment with Consistent Padding */}
      <div className="p-6 sm:p-8">
        <div className="rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-6">
          {/* LANGKAH 1: JENIS KEBUTUHAN */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Pilih Jenis Kebutuhan Tekstil
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Sistem akan menyesuaikan template field spesifikasi yang
                  relevan.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {[
                  {
                    type: "SERAGAM" as const,
                    title: "Seragam dan Pakaian Kerja",
                    desc: "Kemeja kantor, polo, wearpack, rompi. Dilengkapi rincian ukuran per karyawan & packing khusus.",
                  },
                  {
                    type: "MERCHANDISE" as const,
                    title: "Merchandise dan Promosi",
                    desc: "Kaos event, totebag, jaket komunitas. Fokus pada kuantitas fleksibel, sablon/DTF, dan tenggat acara.",
                  },
                  {
                    type: "MAKLON" as const,
                    title: "Maklon untuk Brand Fashion",
                    desc: "Produksi CMT atau full package berulang dengan tech pack, pola/grading, dan standar kualitas ketat.",
                  },
                ].map((opt) => (
                  <div
                    key={opt.type}
                    onClick={() => setCategoryType(opt.type)}
                    className={`cursor-pointer rounded-lg border p-4 text-xs transition-colors ${
                      categoryType === opt.type
                        ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1E40AF]"
                        : "border-[#E5E7EB] hover:bg-[#F9FAFB] text-[#374151]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#111827]">
                        {opt.title}
                      </span>
                      {categoryType === opt.type && (
                        <CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#6B7280]">{opt.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LANGKAH 2: INFORMASI DASAR */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Informasi Dasar Pengadaan
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Tentukan judul proyek dan visibilitas akses untuk UMKM.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Judul RFQ <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Pengadaan Seragam Karyawan Kantor 2027"
                    className="w-full rounded-md border border-[#D1D5DB] p-2.5 text-xs focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Konteks / Deskripsi Singkat Kebutuhan:
                  </label>
                  <textarea
                    rows={3}
                    value={contextDescription}
                    onChange={(e) => setContextDescription(e.target.value)}
                    placeholder="Jelaskan kebutuhan pengadaan Anda, divisi pengguna, atau latar belakang pesanan..."
                    className="w-full rounded-md border border-[#D1D5DB] p-2.5 text-xs focus:border-[#1D4ED8] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Visibilitas RFQ:
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label
                      onClick={() => setVisibility("TERBUKA")}
                      className={`cursor-pointer p-3 rounded-lg border flex items-center justify-between ${
                        visibility === "TERBUKA"
                          ? "border-[#1D4ED8] bg-[#EFF6FF]"
                          : "border-[#E5E7EB]"
                      }`}
                    >
                      <div>
                        <span className="font-bold text-[#111827] block">
                          TERBUKA
                        </span>
                        <span className="text-[11px] text-[#6B7280]">
                          Terlihat oleh seluruh UMKM terverifikasi
                        </span>
                      </div>
                    </label>

                    <label
                      onClick={() => setVisibility("UNDANGAN")}
                      className={`cursor-pointer p-3 rounded-lg border flex items-center justify-between ${
                        visibility === "UNDANGAN"
                          ? "border-[#1D4ED8] bg-[#EFF6FF]"
                          : "border-[#E5E7EB]"
                      }`}
                    >
                      <div>
                        <span className="font-bold text-[#111827] block">
                          UNDANGAN
                        </span>
                        <span className="text-[11px] text-[#6B7280]">
                          Hanya UMKM terpilih yang dapat mengakses
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LANGKAH 3: ITEM & SPESIFIKASI */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Daftar Item & Rincian Ukuran
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Total kuantitas item otomatis dihitung dari rincian ukuran
                    (Size Breakdown).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Item
                </button>
              </div>

              {items.map((item, itemIdx) => (
                <div
                  key={itemIdx}
                  className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-4 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                    <span className="font-bold text-[#1D4ED8]">
                      Item #{itemIdx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(itemIdx)}
                        className="text-[#DC2626] hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus Item
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="font-semibold text-[#374151] block mb-1">
                        Nama Item:
                      </label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => {
                          const upd = [...items];
                          upd[itemIdx].name = e.target.value;
                          setItems(upd);
                        }}
                        className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-[#374151] block mb-1">
                        Jenis Bahan / Kain:
                      </label>
                      <input
                        type="text"
                        value={item.fabricType}
                        onChange={(e) => {
                          const upd = [...items];
                          upd[itemIdx].fabricType = e.target.value;
                          setItems(upd);
                        }}
                        className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-[#374151] block mb-1">
                        Warna:
                      </label>
                      <input
                        type="text"
                        value={item.color}
                        onChange={(e) => {
                          const upd = [...items];
                          upd[itemIdx].color = e.target.value;
                          setItems(upd);
                        }}
                        className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-[#374151] block mb-1">
                        Dekorasi Logo:
                      </label>
                      <select
                        value={item.decorationType}
                        onChange={(e) => {
                          const upd = [...items];
                          upd[itemIdx].decorationType = e.target.value;
                          setItems(upd);
                        }}
                        className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                      >
                        <option value="TIDAK_ADA">Tidak Ada</option>
                        <option value="BORDIR">Bordir Komputer</option>
                        <option value="SABLON">Sablon Manual</option>
                        <option value="DTF">Sablon DTF</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-[#374151] block mb-1">
                        Penempatan Logo:
                      </label>
                      <input
                        type="text"
                        value={item.decorationPlacement || ""}
                        onChange={(e) => {
                          const upd = [...items];
                          upd[itemIdx].decorationPlacement = e.target.value;
                          setItems(upd);
                        }}
                        placeholder="Contoh: Dada Kiri / Punggung"
                        className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="font-semibold text-[#374151] block mb-1">
                        URL Gambar Referensi / Tech Pack:
                      </label>
                      <input
                        type="url"
                        value={item.referencePhotoUrl || ""}
                        onChange={(e) => {
                          const upd = [...items];
                          upd[itemIdx].referencePhotoUrl = e.target.value;
                          setItems(upd);
                        }}
                        placeholder="https://..."
                        className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                      />
                    </div>
                  </div>

                  {/* Rincian Ukuran Fleksibel (Pakaian & Non-Pakaian) */}
                  <div className="space-y-3 pt-2 border-t border-[#E5E7EB]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#374151]">
                        Rincian Ukuran / Varian &amp; Jumlah:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleApplySizePreset(itemIdx, "ALL_SIZE")
                          }
                          className="rounded border border-[#D1D5DB] bg-white px-2 py-0.5 text-[10px] font-medium text-[#374151] hover:bg-[#EFF6FF] hover:border-[#1D4ED8]"
                        >
                          All Size (Non-Pakaian)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplySizePreset(itemIdx, "M_XL")}
                          className="rounded border border-[#D1D5DB] bg-white px-2 py-0.5 text-[10px] font-medium text-[#374151] hover:bg-[#EFF6FF] hover:border-[#1D4ED8]"
                        >
                          M–XL
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleApplySizePreset(itemIdx, "APPAREL")
                          }
                          className="rounded border border-[#D1D5DB] bg-white px-2 py-0.5 text-[10px] font-medium text-[#374151] hover:bg-[#EFF6FF] hover:border-[#1D4ED8]"
                        >
                          S–XXL
                        </button>
                        <span className="font-bold text-[#1D4ED8] bg-white px-2 py-0.5 rounded-md border border-[#E5E7EB]">
                          Total Item: {item.totalQuantity} pcs
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {item.sizes.map((s: WizardItemSize, sizeIdx: number) => (
                        <div
                          key={`${itemIdx}-${s.size}`}
                          className="text-center"
                        >
                          <div className="flex items-center justify-center gap-1 mb-0.5">
                            <label className="font-bold text-[11px] text-[#4B5563]">
                              {s.size}
                            </label>
                            {item.sizes.length > 1 && (
                              <button
                                type="button"
                                title={`Hapus ukuran ${s.size}`}
                                onClick={() =>
                                  handleRemoveItemSize(itemIdx, sizeIdx)
                                }
                                className="text-[10px] text-[#B91C1C] hover:underline"
                              >
                                ×
                              </button>
                            )}
                          </div>
                          <input
                            type="number"
                            min="0"
                            value={s.quantity}
                            onChange={(e) =>
                              handleUpdateItemSize(
                                itemIdx,
                                sizeIdx,
                                parseInt(e.target.value) || 0
                              )
                            }
                            className="w-full rounded-md border border-[#D1D5DB] p-1.5 text-xs text-center bg-white font-mono"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={customSizeInputs[itemIdx] ?? ""}
                        onChange={(e) =>
                          setCustomSizeInputs((prev) => ({
                            ...prev,
                            [itemIdx]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddItemSize(
                              itemIdx,
                              customSizeInputs[itemIdx] ?? ""
                            );
                          }
                        }}
                        placeholder="Ukuran / varian kustom (mis. 30x40cm, Jumbo, Tipe A)"
                        className="flex-1 min-w-[200px] rounded-md border border-[#D1D5DB] px-2.5 py-1.5 text-[11px] bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleAddItemSize(
                            itemIdx,
                            customSizeInputs[itemIdx] ?? ""
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#1D4ED8] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF]"
                      >
                        <Plus className="h-3 w-3" /> Tambah Ukuran
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* LANGKAH 4: ALOKASI & STANDAR ACUAN */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Mode Alokasi Pemenang RFQ
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Tentukan apakah pesanan dialokasikan ke satu mitra konveksi
                  tunggal atau dibagi per lot.
                </p>
              </div>

              <div className="space-y-3">
                <div
                  onClick={() => setAllocationMode("TUNGGAL")}
                  className={`cursor-pointer rounded-lg border p-4 text-xs ${
                    allocationMode === "TUNGGAL"
                      ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1E40AF]"
                      : "border-[#E5E7EB]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#111827]">
                      Satu Pemenang (Tunggal)
                    </span>
                    <CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />
                  </div>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Seluruh kuantitas (
                    {items.reduce((s, it) => s + it.totalQuantity, 0)} pcs)
                    dikerjakan oleh satu UMKM pemenang terbaik.
                  </p>
                </div>

                <div
                  onClick={() => {
                    setAllocationMode("LOT");
                    if (lots.length === 0) {
                      handleAutoSplitLots(lotCount);
                    }
                  }}
                  className={`cursor-pointer rounded border p-4 text-xs ${
                    allocationMode === "LOT"
                      ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1E40AF]"
                      : "border-[#E5E7EB] bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#111827]">
                      Bagi per Lot (Split Award: 2–4 Lot)
                    </span>
                    {allocationMode === "LOT" && (
                      <CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Membagi pesanan skala besar ke beberapa UMKM secara paralel
                    dengan standar konsistensi bahan dan acuan bersama.
                  </p>
                </div>

                {allocationMode === "LOT" && (
                  <div className="space-y-4 rounded border border-[#E5E7EB] bg-white p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label className="font-semibold text-[#111827]">
                          Jumlah Lot:
                        </label>
                        {[2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleAutoSplitLots(n)}
                            className={`rounded border px-2.5 py-1 text-xs font-medium ${
                              lotCount === n
                                ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                                : "border-[#8B93A1] bg-white text-[#111827]"
                            }`}
                          >
                            {n} Lot
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAutoSplitLots(lotCount, "rata")}
                          className="rounded border border-[#8B93A1] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]"
                        >
                          Bagi rata
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleAutoSplitLots(lotCount, "proporsi")
                          }
                          className="rounded border border-[#8B93A1] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]"
                        >
                          Bagi sesuai proporsi
                        </button>
                      </div>
                    </div>

                    {lots.length > 0 && (
                      <div className="space-y-4">
                        {items.map((item, itemIdx) => {
                          const itemLotTotal = lots.reduce(
                            (sum, lot) =>
                              sum +
                              lot.sizes
                                .filter((s) => (s.itemIndex ?? 0) === itemIdx)
                                .reduce((ss, cur) => ss + cur.quantity, 0),
                            0
                          );
                          const isItemExact =
                            itemLotTotal === item.totalQuantity;
                          return (
                            <div
                              key={itemIdx}
                              className="overflow-x-auto border border-[#E5E7EB] rounded-[4px] bg-white"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs">
                                <span className="font-semibold text-[#111827]">
                                  Item #{itemIdx + 1}: {item.name}
                                </span>
                                <span
                                  className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-[2px] ${
                                    isItemExact
                                      ? "bg-[#DCFCE7] text-[#166534]"
                                      : "bg-[#FEE2E2] text-[#991B1B]"
                                  }`}
                                >
                                  {itemLotTotal} / {item.totalQuantity} pcs
                                </span>
                              </div>
                              <table className="w-full text-left text-xs">
                                <thead className="border-b border-[#E5E7EB] bg-[#FAFBFC] text-[#374151]">
                                  <tr>
                                    <th className="px-3 py-2 font-semibold">
                                      Lot
                                    </th>
                                    {item.sizes.map((s) => (
                                      <th
                                        key={`${itemIdx}-${s.size}`}
                                        className="px-3 py-2 font-semibold"
                                      >
                                        {s.size}
                                      </th>
                                    ))}
                                    <th className="px-3 py-2 font-semibold">
                                      Subtotal
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E5E7EB]">
                                  {lots.map((lot, lotIdx) => {
                                    const itemSizesInLot = lot.sizes.filter(
                                      (s) => (s.itemIndex ?? 0) === itemIdx
                                    );
                                    const rowSubtotal = itemSizesInLot.reduce(
                                      (ss, cur) => ss + cur.quantity,
                                      0
                                    );
                                    return (
                                      <tr key={`${itemIdx}-${lot.name}`}>
                                        <td className="px-3 py-2 font-semibold text-[#111827]">
                                          Lot {lot.name}
                                        </td>
                                        {item.sizes.map((sz) => {
                                          const cell = itemSizesInLot.find(
                                            (s) => s.size === sz.size
                                          );
                                          return (
                                            <td
                                              key={`${itemIdx}-${lot.name}-${sz.size}`}
                                              className="px-2 py-1.5"
                                            >
                                              <input
                                                type="number"
                                                min={0}
                                                value={cell?.quantity ?? 0}
                                                onChange={(e) =>
                                                  handleLotCellChange(
                                                    lotIdx,
                                                    itemIdx,
                                                    sz.size,
                                                    Number(e.target.value)
                                                  )
                                                }
                                                className="w-16 rounded border border-[#8B93A1] px-2 py-1 text-xs font-mono"
                                              />
                                            </td>
                                          );
                                        })}
                                        <td className="px-3 py-2 font-mono font-bold text-[#111827]">
                                          {rowSubtotal} pcs
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {(() => {
                      const totalAllItemsQty = items.reduce(
                        (s, it) => s + (it.totalQuantity || 0),
                        0
                      );
                      const lotCheck = validateLotAllocation({
                        allocationMode: "LOT",
                        totalItemQuantity: totalAllItemsQty,
                        maxLotsPerUmkm,
                        materialConsistencyRule,
                        referenceStandard: {
                          goldenSampleType,
                          dimensionTolerance,
                          colorReference,
                          aqlStandard,
                        },
                        pricePolicy,
                        lots,
                      });
                      const sumLots = lots.reduce((s, l) => s + l.qtyTotal, 0);
                      return (
                        <div className="space-y-1.5">
                          <div
                            className={`rounded border px-3 py-2 text-xs font-medium ${
                              sumLots === totalAllItemsQty
                                ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                                : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                            }`}
                          >
                            Total alokasi seluruh lot: {sumLots} /{" "}
                            {totalAllItemsQty} pcs ({items.length} item)
                          </div>
                          {lotCheck.errors.map((err, i) => (
                            <p key={i} className="text-xs text-[#991B1B]">
                              • {err}
                            </p>
                          ))}
                          {lotCheck.warnings.map((w, i) => (
                            <p key={i} className="text-xs text-[#92400E]">
                              • {w}
                            </p>
                          ))}
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 gap-3 border-t border-[#E5E7EB] pt-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-semibold text-[#111827]">
                          Maks. Lot per UMKM
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={lotCount}
                          value={maxLotsPerUmkm}
                          onChange={(e) =>
                            setMaxLotsPerUmkm(Number(e.target.value))
                          }
                          className="w-full rounded border border-[#8B93A1] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-[#111827]">
                          Aturan Konsistensi Bahan
                        </label>
                        <select
                          value={materialConsistencyRule}
                          onChange={(e) =>
                            setMaterialConsistencyRule(
                              e.target.value as MaterialConsistencyRule
                            )
                          }
                          className="w-full rounded border border-[#8B93A1] px-2.5 py-1.5 text-xs"
                        >
                          <option value="DISEDIAKAN_PEMBELI">
                            Disediakan Pembeli (CMT)
                          </option>
                          <option value="SATU_SUMBER">
                            Satu Sumber / Kode Kain Tertentu
                          </option>
                          <option value="BEBAS_DENGAN_TOLERANSI">
                            Bebas dengan Toleransi
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-[#111827]">
                          Standar Acuan (Golden Sample)
                        </label>
                        <select
                          value={goldenSampleType}
                          onChange={(e) =>
                            setGoldenSampleType(
                              e.target
                                .value as ReferenceStandard["goldenSampleType"]
                            )
                          }
                          className="w-full rounded border border-[#8B93A1] px-2.5 py-1.5 text-xs"
                        >
                          <option value="TECH_PACK_AND_SAMPLE">
                            Tech Pack Terkunci + Sampel Fisik
                          </option>
                          <option value="TECH_PACK_LOCKED">
                            Tech Pack Terkunci
                          </option>
                          <option value="PHYSICAL_SAMPLE">
                            Sampel Fisik Pembeli
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-[#111827]">
                          Kebijakan Harga Antar-Lot
                        </label>
                        <select
                          value={pricePolicy}
                          onChange={(e) =>
                            setPricePolicy(e.target.value as LotPricePolicy)
                          }
                          className="w-full rounded border border-[#8B93A1] px-2.5 py-1.5 text-xs"
                        >
                          <option value="PAY_AS_BID">
                            Pay-As-Bid (Sesuai Tawaran)
                          </option>
                          <option value="HARGA_DISAMAKAN">
                            Harga Disamakan (Terendah)
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-[#111827]">
                          Toleransi Dimensi
                        </label>
                        <input
                          type="text"
                          value={dimensionTolerance}
                          onChange={(e) =>
                            setDimensionTolerance(e.target.value)
                          }
                          className="w-full rounded border border-[#8B93A1] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-[#111827]">
                          Acuan Warna / Kode Kain
                        </label>
                        <input
                          type="text"
                          value={colorReference}
                          onChange={(e) => setColorReference(e.target.value)}
                          className="w-full rounded border border-[#8B93A1] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-[#111827]">
                          Standar AQL
                        </label>
                        <input
                          type="text"
                          value={aqlStandard}
                          onChange={(e) => setAqlStandard(e.target.value)}
                          className="w-full rounded border border-[#8B93A1] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2 pt-5">
                        <input
                          id="allowBackupLot"
                          type="checkbox"
                          checked={allowBackupLot}
                          onChange={(e) => setAllowBackupLot(e.target.checked)}
                        />
                        <label
                          htmlFor="allowBackupLot"
                          className="font-semibold text-[#111827]"
                        >
                          Siapkan Lot Backup (Runner-up)
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LANGKAH 5: PERSYARATAN */}
          {currentStep === 5 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Persyaratan Kemitraan Konveksi
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Pilih kriteria kualifikasi yang harus dipenuhi oleh calon
                  penawar.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={needNib}
                    onChange={(e) => setNeedNib(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded text-[#1D4ED8]"
                  />
                  <div>
                    <span className="font-bold text-[#111827] block">
                      Nomor Induk Berusaha (NIB) Resmi (Wajib)
                    </span>
                    <span className="text-[#6B7280]">
                      UMKM wajib memiliki izin legalitas usaha OSS yang
                      terverifikasi platform.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={needLabTestReq}
                    onChange={(e) => setNeedLabTestReq(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded text-[#1D4ED8]"
                  />
                  <div>
                    <span className="font-bold text-[#111827] block">
                      Hasil Uji Lab Kain (Wajib)
                    </span>
                    <span className="text-[#6B7280]">
                      Meminta bukti pengujian susut kain dan ketahanan luntur
                      warna sebelum produksi massal.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={needCorporateExp}
                    onChange={(e) => setNeedCorporateExp(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded text-[#1D4ED8]"
                  />
                  <div>
                    <span className="font-bold text-[#111827] block">
                      Pengalaman Seragam Korporasi (Nilai Tambah)
                    </span>
                    <span className="text-[#6B7280]">
                      Memberikan prioritas pada UMKM yang memiliki rekam jejak
                      portofolio seragam kerja kantor.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* LANGKAH 6: SAMPEL */}
          {currentStep === 6 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Ketentuan Pembuatan Sampel (Golden Sample)
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Atur apakah penawar wajib mengirimkan sampel fisik sebelum
                  produksi dimulai.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#111827]">
                    <input
                      type="radio"
                      name="sampleToggle"
                      checked={needSample}
                      onChange={() => setNeedSample(true)}
                    />
                    Perlu Pembuatan Sampel (Dianjurkan)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#111827]">
                    <input
                      type="radio"
                      name="sampleToggle"
                      checked={!needSample}
                      onChange={() => setNeedSample(false)}
                    />
                    Tanpa Sampel (Langsung Produksi)
                  </label>
                </div>

                {needSample && (
                  <div className="p-4 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                    <div>
                      <label className="font-semibold text-[#374151] block mb-1">
                        Penanggung Biaya Sampel:
                      </label>
                      <select
                        value={sampleCostBearer}
                        onChange={(e) => setSampleCostBearer(e.target.value)}
                        className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                      >
                        <option value="DIKREDITKAN">
                          Dikreditkan ke total nilai order bila menang
                          (Dianjurkan)
                        </option>
                        <option value="PEMBELI">Ditanggung Pembeli</option>
                        <option value="UMKM">Ditanggung UMKM</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-semibold text-[#374151] block mb-1">
                          Jumlah Sampel per Item:
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={sampleCount}
                          onChange={(e) =>
                            setSampleCount(parseInt(e.target.value) || 1)
                          }
                          className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-[#374151] block mb-1">
                          Batas Waktu Sampel (Hari):
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={sampleDeadlineDays}
                          onChange={(e) =>
                            setSampleDeadlineDays(parseInt(e.target.value) || 7)
                          }
                          className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LANGKAH 7: JADWAL & PENGIRIMAN */}
          {currentStep === 7 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Jadwal Pengadaan & Lokasi Pengiriman
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Tenggat penawaran minimal 3 hari sejak terbit. Tenggat Q&A
                  harus sebelum penawaran.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Tenggat Tanya Jawab (Q&A):
                  </label>
                  <input
                    type="date"
                    value={qaDeadline}
                    onChange={(e) => setQaDeadline(e.target.value)}
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Tenggat Penawaran (Quotation Deadline):
                  </label>
                  <input
                    type="date"
                    value={quotationDeadline}
                    onChange={(e) => setQuotationDeadline(e.target.value)}
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Target Tanggal Pengiriman Selesai:
                  </label>
                  <input
                    type="date"
                    value={targetDeliveryDate}
                    onChange={(e) => setTargetDeliveryDate(e.target.value)}
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Alamat / Kota Lokasi Pengiriman:
                  </label>
                  <input
                    type="text"
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value)}
                    placeholder="Contoh: Gudang Daan Mogot, Tangerang"
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* LANGKAH 8: KOMERSIAL & PEMBAYARAN */}
          {currentStep === 8 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Ketentuan Komersial & Pembayaran Escrow
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Semua transaksi didanai penuh ke escrow platform untuk
                  keamanan kedua pihak.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] divide-y divide-[#E5E7EB]">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white">
                    <div>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5B6475] block">
                        Termin Rilis Escrow
                      </span>
                      <span className="text-xs font-semibold text-[#0E1422]">
                        Pembagian Pencairan Dana (Total 100%)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[20, 30, 40, 50].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setStage1Percent(pct)}
                          className={`rounded-[2px] border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                            stage1Percent === pct
                              ? "border-[#2862E0] bg-[#2862E0] text-white"
                              : "border-[#E5E7EB] bg-white text-[#5B6475] hover:border-[#2862E0] hover:text-[#2862E0]"
                          }`}
                        >
                          {pct}:{100 - pct}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#0E1422]">
                        Tahap 1 — Bahan Tiba (%)
                      </span>
                      <input
                        type="number"
                        min={10}
                        max={70}
                        value={stage1Percent}
                        onChange={(e) => {
                          const v = Math.min(
                            70,
                            Math.max(10, parseInt(e.target.value, 10) || 10)
                          );
                          setStage1Percent(v);
                        }}
                        className="w-full h-9 rounded-[4px] border border-[#E5E7EB] bg-white px-3 font-mono text-xs text-[#0E1422] focus:border-[#2862E0] focus:outline-none focus:ring-1 focus:ring-[#2862E0]"
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#5B6475]">
                        Tahap 2 — Lolos QC Akhir (%)
                      </span>
                      <input
                        type="number"
                        disabled
                        value={stage2Percent}
                        className="w-full h-9 rounded-[4px] border border-[#E5E7EB] bg-[#F1F3F5] px-3 font-mono text-xs text-[#5B6475] cursor-not-allowed"
                      />
                    </label>
                  </div>
                  <div className="px-4 py-3 bg-[#EFF4FE] text-[11px] text-[#1E40AF] space-y-1">
                    <p>
                      <strong className="font-mono">{stage1Percent}%</strong>{" "}
                      dirilis saat bahan baku tiba &amp; diverifikasi di
                      workshop UMKM ·{" "}
                      <strong className="font-mono">{stage2Percent}%</strong>{" "}
                      dirilis setelah seluruh pesanan lolos QC akhir.
                    </p>
                    <p className="text-[#1E3A8A]/80">
                      Komisi platform 5% dipotong otomatis dari tiap pencairan.
                      Skema dapat diubah selama RFQ belum diterbitkan.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Estimasi Anggaran Indikatif (Rp)
                  </label>
                  <input
                    type="number"
                    value={indicativeBudget}
                    onChange={(e) => setIndicativeBudget(e.target.value)}
                    placeholder="Contoh: 35000000"
                    className="w-full rounded-md border border-[#D1D5DB] p-2.5 text-xs bg-white font-mono"
                  />
                  <span className="text-[11px] text-[#6B7280] block mt-1">
                    Bersifat informasi panduan bagi UMKM dan bukan batas
                    mengikat.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* LANGKAH 9: BOBOT EVALUASI */}
          {currentStep === 9 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Bobot Evaluasi Penawaran Masuk
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Atur persentase bobot penilaian kriteria. Total harus 100%.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Harga Penawaran (%):
                  </label>
                  <input
                    type="number"
                    value={evalWeights.price}
                    onChange={(e) =>
                      setEvalWeights({
                        ...evalWeights,
                        price: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white text-center font-bold"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Kesesuaian Bahan & Sampel (%):
                  </label>
                  <input
                    type="number"
                    value={evalWeights.compliance}
                    onChange={(e) =>
                      setEvalWeights({
                        ...evalWeights,
                        compliance: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white text-center font-bold"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Kecepatan & Jadwal Kirim (%):
                  </label>
                  <input
                    type="number"
                    value={evalWeights.timeline}
                    onChange={(e) =>
                      setEvalWeights({
                        ...evalWeights,
                        timeline: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white text-center font-bold"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#374151] block mb-1">
                    Reputasi & Readiness Score (%):
                  </label>
                  <input
                    type="number"
                    value={evalWeights.reputation}
                    onChange={(e) =>
                      setEvalWeights({
                        ...evalWeights,
                        reputation: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-md border border-[#D1D5DB] p-2 text-xs bg-white text-center font-bold"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between text-xs">
                <span className="font-semibold text-[#4B5563]">
                  Total Bobot:
                </span>
                <span
                  className={`font-bold font-mono text-sm ${
                    evalWeights.price +
                      evalWeights.compliance +
                      evalWeights.timeline +
                      evalWeights.reputation ===
                    100
                      ? "text-[#15803D]"
                      : "text-[#DC2626]"
                  }`}
                >
                  {evalWeights.price +
                    evalWeights.compliance +
                    evalWeights.timeline +
                    evalWeights.reputation}
                  % / 100%
                </span>
              </div>
            </div>
          )}

          {/* LANGKAH 10: TINJAU & TERBITKAN */}
          {currentStep === 10 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-sm font-bold text-[#111827]">
                  Tinjau Ringkasan RFQ Sebelum Diterbitkan
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Setelah diterbitkan (OPEN), perubahan spesifikasi hanya dapat
                  dilakukan melalui Addendum resmi.
                </p>
              </div>

              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-xs space-y-3">
                <div className="flex justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="text-[#6B7280]">Judul RFQ:</span>
                  <span className="font-bold text-[#111827]">{title}</span>
                </div>
                <div className="flex justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="text-[#6B7280]">Kategori & Mode:</span>
                  <span className="font-bold text-[#111827]">
                    {categoryType} ·{" "}
                    {allocationMode === "LOT"
                      ? "LOT (Split Award)"
                      : "TUNGGAL (Satu Pemenang)"}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="text-[#6B7280]">Total Kuantitas:</span>
                  <span className="font-bold text-[#1D4ED8]">
                    {items.reduce((s, it) => s + it.totalQuantity, 0)} pcs (
                    {items.length} item)
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="text-[#6B7280]">Tenggat Penawaran:</span>
                  <span className="font-bold text-[#111827]">
                    {new Date(quotationDeadline).toLocaleDateString("id-ID")}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="text-[#6B7280]">Termin Rilis Escrow:</span>
                  <span className="font-bold font-mono text-[#111827]">
                    {stage1Percent}% : {stage2Percent}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Estimasi Anggaran:</span>
                  <span className="font-bold text-[#111827]">
                    {indicativeBudget
                      ? `Rp${parseInt(indicativeBudget).toLocaleString("id-ID")}`
                      : "Tidak ditentukan"}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex items-start gap-2.5">
                <div>
                  <span className="font-bold block">
                    Estimasi Kandidat yang Cocok
                  </span>
                  <span className="text-[11px]">
                    Estimasi kandidat belum tersedia pada langkah ini. Kandidat
                    UMKM akan dihitung dari data kapabilitas dan kesiapan UMKM
                    yang tersimpan.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation Bar within Step Container */}
        <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-5 mt-6">
          <button
            type="button"
            disabled={currentStep === 1}
            onClick={handlePrev}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#8B93A1] bg-white px-4 py-2 text-xs font-semibold text-[#0E1422] hover:bg-[#FAFBFC] disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={savingDraft || publishing}
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#8B93A1] bg-white px-4 py-2 text-xs font-semibold text-[#0E1422] hover:bg-[#FAFBFC] disabled:opacity-50 transition-colors"
            >
              <Save className="h-3.5 w-3.5 text-[#2862E0]" />
              {savingDraft ? "Menyimpan..." : "Simpan Draft"}
            </button>

            {currentStep < totalSteps ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#2862E0] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2858B8] transition-colors"
              >
                Lanjut
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublish}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#15803D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50 transition-colors"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {publishing ? "Menerbitkan..." : "Terbitkan RFQ Sekarang"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
