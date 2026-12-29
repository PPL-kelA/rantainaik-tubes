"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Trash2,
  Send,
  Save,
  Layers,
  Package,
  ShieldCheck,
} from "lucide-react";
import { PageHeader, StatusBadge, Button } from "@/components/ui";
import { saveQuotationAction } from "@/modules/quotations/actions";
import {
  calculateComplianceSummary,
  calculateQuotationTotal,
  type ComplianceAnswer,
} from "@/modules/quotations/rules";

interface RfqFormProps {
  rfq: {
    id: string;
    rfqNumber: string;
    title: string;
    status: string;
    allocationMode: "TUNGGAL" | "LOT";
    maxLotsPerUmkm: number;
    materialConsistencyRule: string | null;
    pricePolicy: string | null;
    defaultMaterialRef?: string;
    quotationDeadline: string;
    targetDeliveryDate: string;
    targetLeadTimeDays: number;
    needSample: boolean;
    sampleCount: number | null;
    sampleCostBearer: string | null;
    industryOrgName: string;
    industryOrgCity: string;
    items: Array<{
      id: string;
      name: string;
      fabricType: string;
      color: string;
      decorationType: string | null;
      totalQuantity: number;
      sizes: Array<{ size: string; quantity: number }>;
    }>;
    lots: Array<{
      id: string;
      name: string;
      qtyTotal: number;
      status: string;
      sizes: Array<{ rfqItemId?: string; size: string; quantity: number }>;
    }>;
    requirements: Array<{
      id: string;
      type: string;
      description: string;
      isMandatory: boolean;
    }>;
  };
  existing: {
    id: string;
    version: number;
    status: string;
    validUntil: string;
    includePpn: boolean;
    leadTimeDays: number;
    allocatedCapacity: number;
    fulfillableDate: string;
    shippingBearer: string;
    rejectPolicy: string;
    notes: string;
    items: Array<{
      rfqItemId: string;
      unitPrice: number;
      quantity: number;
      offeredMaterial: string;
      materialStatus: "SESUAI" | "ALTERNATIF";
      offeredDecoration: string;
    }>;
    extraCosts: Array<{
      name: string;
      amount: number;
      unit: "SEKALI" | "PER_PCS";
    }>;
    compliances: Array<{
      requirementId: string;
      answer: ComplianceAnswer;
      notes: string;
    }>;
    lots: Array<{
      rfqLotId: string;
      unitPrice: number;
      leadTimeDays: number;
      allocatedCapacity: number;
      materialSource: string;
      willingEqualPrice: boolean;
      willingExtraLot: boolean;
    }>;
  } | null;
  umkmVerificationStatus: "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";
  monthlyCapacity: number;
  existingActiveCommitment: number;
  isDeadlinePassed: boolean;
}

interface ExtraCostRow {
  name: string;
  amount: string;
  unit: "SEKALI" | "PER_PCS";
}

interface ItemRowState {
  rfqItemId: string;
  unitPrice: string;
  offeredMaterial: string;
  materialStatus: "SESUAI" | "ALTERNATIF";
  offeredDecoration: string;
}

interface LotRowState {
  selected: boolean;
  rfqLotId: string;
  unitPrice: string;
  leadTimeDays: string;
  allocatedCapacity: string;
  materialSourceType: string;
  materialSourceDetail: string;
  willingEqualPrice: boolean;
  willingExtraLot: boolean;
}

const MATERIAL_SOURCE_OPTIONS = [
  "Kode kain sesuai RFQ",
  "Disediakan oleh pembeli",
  "Stok / pemasok sendiri",
] as const;

function parseMaterialSource(raw: string | undefined): {
  type: string;
  detail: string;
} {
  if (!raw) return { type: "Kode kain sesuai RFQ", detail: "" };
  for (const opt of MATERIAL_SOURCE_OPTIONS) {
    if (raw === opt) return { type: opt, detail: "" };
    if (raw.startsWith(`${opt} — `)) {
      return { type: opt, detail: raw.slice(opt.length + 3) };
    }
  }
  return { type: "Stok / pemasok sendiri", detail: raw };
}

function buildMaterialSource(type: string, detail: string): string {
  const trimmed = detail.trim();
  return trimmed ? `${type} — ${trimmed}` : type;
}

function formatFriendlyError(raw: string): string {
  return raw
    .replace(/\s*\(7\.4\.3\)/g, "")
    .replace(/\s*\(Q-\d+\)/g, "")
    .replace(/\s*\(BR-\d+\)/g, "")
    .replace(/\s*\(R-\d+\)/g, "")
    .trim();
}

function formatRupiah(val: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);
}

function defaultDatePlusDays(days: number) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function QuotationFormClient({
  rfq,
  existing,
  umkmVerificationStatus,
  monthlyCapacity,
  existingActiveCommitment,
  isDeadlinePassed,
}: RfqFormProps) {
  const router = useRouter();
  const isFinalized =
    existing !== null &&
    ["ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"].includes(existing.status);
  const isVerified = umkmVerificationStatus === "VERIFIED";
  const isReadOnly = isFinalized || isDeadlinePassed || !isVerified;

  const isRevision =
    existing !== null &&
    [
      "REVISION_REQUESTED",
      "NEEDS_CONFIRMATION",
      "SUBMITTED",
      "RESUBMITTED",
    ].includes(existing.status);

  // State Item (Mode TUNGGAL)
  const [itemRows, setItemRows] = useState<ItemRowState[]>(() =>
    rfq.items.map((item) => {
      const prev = existing?.items.find((i) => i.rfqItemId === item.id);
      return {
        rfqItemId: item.id,
        unitPrice: prev ? String(prev.unitPrice) : "",
        offeredMaterial: prev?.offeredMaterial ?? item.fabricType,
        materialStatus: prev?.materialStatus ?? "SESUAI",
        offeredDecoration: prev?.offeredDecoration ?? item.decorationType ?? "",
      };
    })
  );

  // State Lot (Mode LOT — PBI-149)
  const [lotRows, setLotRows] = useState<LotRowState[]>(() =>
    rfq.lots.map((lot) => {
      const prev = existing?.lots.find((l) => l.rfqLotId === lot.id);
      const parsedSource = parseMaterialSource(prev?.materialSource);
      return {
        selected: Boolean(prev) && lot.status === "OPEN",
        rfqLotId: lot.id,
        unitPrice: prev ? String(prev.unitPrice) : "",
        leadTimeDays: prev
          ? String(prev.leadTimeDays)
          : String(Math.min(28, rfq.targetLeadTimeDays)),
        allocatedCapacity: prev
          ? String(prev.allocatedCapacity)
          : String(lot.qtyTotal),
        materialSourceType: parsedSource.type,
        materialSourceDetail: prev?.materialSource
          ? parsedSource.detail
          : (rfq.defaultMaterialRef ?? ""),
        willingEqualPrice: prev?.willingEqualPrice ?? false,
        willingExtraLot: prev?.willingExtraLot ?? false,
      };
    })
  );
  const [lotLimitWarning, setLotLimitWarning] = useState<string | null>(null);
  const [lotItemCapacities, setLotItemCapacities] = useState<
    Record<string, Record<string, string>>
  >(() => {
    const initial: Record<string, Record<string, string>> = {};
    for (const lot of rfq.lots) {
      initial[lot.id] = {};
      for (const item of rfq.items) {
        const itemQtyInLot = lot.sizes
          .filter((s) => s.rfqItemId === item.id)
          .reduce((sum, s) => sum + s.quantity, 0);
        initial[lot.id][item.id] = String(itemQtyInLot);
      }
    }
    return initial;
  });

  // State Biaya Tambahan Dinamis
  const [extraCosts, setExtraCosts] = useState<ExtraCostRow[]>(
    () =>
      existing?.extraCosts.map((c) => ({
        name: c.name,
        amount: String(c.amount),
        unit: c.unit,
      })) ?? []
  );

  // State Jadwal, Kapasitas & Komersial
  const [leadTimeDays, setLeadTimeDays] = useState<string>(
    existing
      ? String(existing.leadTimeDays)
      : String(Math.min(28, rfq.targetLeadTimeDays))
  );
  const [allocatedCapacity, setAllocatedCapacity] = useState<string>(
    existing
      ? String(existing.allocatedCapacity)
      : String(rfq.items.reduce((sum, it) => sum + it.totalQuantity, 0))
  );
  const [fulfillableDate, setFulfillableDate] = useState<string>(
    existing?.fulfillableDate ?? rfq.targetDeliveryDate.slice(0, 10)
  );
  const [validUntil, setValidUntil] = useState<string>(
    existing?.validUntil ?? defaultDatePlusDays(14)
  );
  const [includePpn, setIncludePpn] = useState<boolean>(
    existing?.includePpn ?? false
  );
  const [shippingBearer, setShippingBearer] = useState<string>(
    existing?.shippingBearer ?? "UMKM (Franco Gudang Pembeli)"
  );
  const [rejectPolicy, setRejectPolicy] = useState<string>(
    existing?.rejectPolicy ?? "Perbaikan / penggantian 100% produk cacat"
  );
  const [notes, setNotes] = useState<string>(existing?.notes ?? "");

  // State Matriks Kesesuaian
  const [compliances, setCompliances] = useState<
    Array<{ requirementId: string; answer: ComplianceAnswer; notes: string }>
  >(() =>
    rfq.requirements.map((req) => {
      const prev = existing?.compliances.find(
        (c) => c.requirementId === req.id
      );
      return {
        requirementId: req.id,
        answer: prev?.answer ?? "SESUAI",
        notes: prev?.notes ?? "",
      };
    })
  );

  const [submitting, setSubmitting] = useState<"DRAFT" | "SUBMIT" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [resultModal, setResultModal] = useState<{
    kind: "success" | "error";
    title: string;
    message: string;
    details?: string[];
  } | null>(null);

  // Perhitungan Total Otomatis
  const selectedLotRows = lotRows.filter((l) => l.selected);

  const totalQty = useMemo(() => {
    if (rfq.allocationMode === "LOT") {
      return selectedLotRows.reduce((sum, row) => {
        const lot = rfq.lots.find((l) => l.id === row.rfqLotId);
        return sum + (lot?.qtyTotal ?? 0);
      }, 0);
    }
    return rfq.items.reduce((sum, it) => sum + it.totalQuantity, 0);
  }, [rfq.allocationMode, rfq.items, rfq.lots, selectedLotRows]);

  const itemsSubtotal = useMemo(() => {
    if (rfq.allocationMode === "LOT") {
      return selectedLotRows.reduce((sum, row) => {
        const lot = rfq.lots.find((l) => l.id === row.rfqLotId);
        const price = Math.max(0, Math.round(Number(row.unitPrice) || 0));
        return sum + price * (lot?.qtyTotal ?? 0);
      }, 0);
    }
    return itemRows.reduce((sum, row) => {
      const item = rfq.items.find((it) => it.id === row.rfqItemId);
      const price = Math.max(0, Math.round(Number(row.unitPrice) || 0));
      return sum + price * (item?.totalQuantity ?? 0);
    }, 0);
  }, [rfq.allocationMode, rfq.items, rfq.lots, itemRows, selectedLotRows]);

  const parsedExtraCosts = useMemo(
    () =>
      extraCosts
        .filter((c) => c.name.trim().length > 0 || Number(c.amount) > 0)
        .map((c) => ({
          name: c.name.trim(),
          amount: Math.max(0, Math.round(Number(c.amount) || 0)),
          unit: c.unit,
        })),
    [extraCosts]
  );

  const totalAmount = useMemo(() => {
    const itemsForCalc =
      rfq.allocationMode === "LOT"
        ? selectedLotRows.map((row) => ({
            unitPrice: Math.max(0, Math.round(Number(row.unitPrice) || 0)),
            quantity:
              rfq.lots.find((l) => l.id === row.rfqLotId)?.qtyTotal ?? 0,
          }))
        : itemRows.map((row) => ({
            unitPrice: Math.max(0, Math.round(Number(row.unitPrice) || 0)),
            quantity:
              rfq.items.find((it) => it.id === row.rfqItemId)?.totalQuantity ??
              0,
          }));
    return calculateQuotationTotal(itemsForCalc, parsedExtraCosts, totalQty);
  }, [
    rfq.allocationMode,
    rfq.items,
    rfq.lots,
    itemRows,
    selectedLotRows,
    parsedExtraCosts,
    totalQty,
  ]);

  const extraCostsSubtotal = totalAmount - itemsSubtotal;

  // Ringkasan Matriks Kesesuaian
  const complianceSummary = useMemo(
    () =>
      calculateComplianceSummary(
        compliances.map((c) => {
          const req = rfq.requirements.find((r) => r.id === c.requirementId);
          return {
            requirementId: c.requirementId,
            isMandatory: req?.isMandatory ?? false,
            answer: c.answer,
            notes: c.notes,
          };
        })
      ),
    [compliances, rfq.requirements]
  );

  // Perhitungan Kapasitas Aktif (Q-08)
  const effectiveAllocatedCapacity =
    rfq.allocationMode === "LOT"
      ? selectedLotRows.reduce(
          (sum, row) =>
            sum + Math.max(0, Math.round(Number(row.allocatedCapacity) || 0)),
          0
        )
      : Math.max(0, Math.round(Number(allocatedCapacity) || 0));

  const projectedCapacityUsage =
    existingActiveCommitment + effectiveAllocatedCapacity;
  const projectedCapacityPct =
    monthlyCapacity > 0
      ? Math.round((projectedCapacityUsage / monthlyCapacity) * 100)
      : 0;
  const isOverCommitted =
    monthlyCapacity > 0 && projectedCapacityUsage > monthlyCapacity;

  const effectiveLeadTime =
    rfq.allocationMode === "LOT" && selectedLotRows.length > 0
      ? Math.max(...selectedLotRows.map((r) => Number(r.leadTimeDays) || 0))
      : Number(leadTimeDays) || 0;
  const isLeadTimeOverTarget = effectiveLeadTime > rfq.targetLeadTimeDays;

  // Toggle pilihan lot dengan batas maxLotsPerUmkm (PBI-149)
  const toggleLotSelection = (rfqLotId: string) => {
    setLotLimitWarning(null);
    const current = lotRows.find((r) => r.rfqLotId === rfqLotId);
    if (!current) return;

    if (!current.selected && selectedLotRows.length >= rfq.maxLotsPerUmkm) {
      setLotLimitWarning(
        `Maksimal ${rfq.maxLotsPerUmkm} lot per UMKM untuk RFQ ${rfq.rfqNumber}. Batalkan pilihan lot lain terlebih dahulu untuk mengganti lot.`
      );
      return;
    }

    setLotRows((prev) =>
      prev.map((row) =>
        row.rfqLotId === rfqLotId ? { ...row, selected: !row.selected } : row
      )
    );
  };

  const handleSubmit = async (intent: "DRAFT" | "SUBMIT") => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setWarnings([]);
    setSubmitting(intent);

    try {
      const payload = {
        quotationId: existing?.id ?? null,
        rfqId: rfq.id,
        intent,
        validUntil,
        includePpn,
        leadTimeDays: Math.max(1, Math.round(Number(leadTimeDays) || 1)),
        allocatedCapacity: Math.max(
          0,
          Math.round(Number(allocatedCapacity) || 0)
        ),
        fulfillableDate,
        shippingBearer,
        rejectPolicy,
        notes,
        items:
          rfq.allocationMode === "TUNGGAL"
            ? itemRows.map((row) => ({
                rfqItemId: row.rfqItemId,
                unitPrice: Math.max(0, Math.round(Number(row.unitPrice) || 0)),
                quantity:
                  rfq.items.find((it) => it.id === row.rfqItemId)
                    ?.totalQuantity ?? 1,
                offeredMaterial: row.offeredMaterial,
                materialStatus: row.materialStatus,
                offeredDecoration: row.offeredDecoration || null,
              }))
            : [],
        extraCosts: parsedExtraCosts,
        compliances: compliances.map((c) => ({
          requirementId: c.requirementId,
          answer: c.answer,
          notes: c.notes || null,
        })),
        lots:
          rfq.allocationMode === "LOT"
            ? selectedLotRows.map((row) => ({
                rfqLotId: row.rfqLotId,
                unitPrice: Math.max(0, Math.round(Number(row.unitPrice) || 0)),
                leadTimeDays: Math.max(
                  1,
                  Math.round(Number(row.leadTimeDays) || 1)
                ),
                allocatedCapacity: Math.max(
                  0,
                  Math.round(Number(row.allocatedCapacity) || 0)
                ),
                materialSource: buildMaterialSource(
                  row.materialSourceType,
                  row.materialSourceDetail
                ),
                willingEqualPrice: row.willingEqualPrice,
                willingExtraLot: row.willingExtraLot,
              }))
            : [],
      };

      const res = await saveQuotationAction(payload);
      if (!res.success) {
        const rawErr = res.error || "Gagal menyimpan penawaran";
        const friendlyErr = formatFriendlyError(rawErr);
        setErrorMsg(friendlyErr);
        setResultModal({
          kind: "error",
          title: "Penawaran Belum Dapat Dikirim",
          message: friendlyErr,
        });
      } else {
        setWarnings(res.warnings ?? []);
        const msg =
          intent === "DRAFT"
            ? `Draft penawaran berhasil disimpan dengan total ${formatRupiah(res.totalAmount)}.`
            : isRevision
              ? `Revisi penawaran v${res.version} berhasil dikirim dengan total ${formatRupiah(res.totalAmount)}.`
              : `Penawaran berhasil dikirim dengan total ${formatRupiah(res.totalAmount)} dan kesesuaian ${res.sesuaiCount}/${res.totalRequirements}.`;
        setSuccessMsg(msg);
        setResultModal({
          kind: "success",
          title:
            intent === "DRAFT"
              ? "Draft Berhasil Disimpan"
              : isRevision
                ? `Revisi v${res.version} Berhasil Dikirim`
                : "Penawaran Berhasil Dikirim",
          message: msg,
          details: (res.warnings ?? []).map(formatFriendlyError),
        });
        router.refresh();
      }
    } catch {
      const netErr = "Terjadi kesalahan jaringan saat mengirim penawaran.";
      setErrorMsg(netErr);
      setResultModal({
        kind: "error",
        title: "Koneksi Bermasalah",
        message: netErr,
      });
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="w-full space-y-0 divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      {/* 1. Header */}
      <div className="p-6 space-y-4">
        <nav className="flex items-center gap-2 text-xs text-[#5B6475]">
          <Link
            href={`/umkm/rfq/${rfq.rfqNumber}`}
            className="flex items-center gap-1 hover:text-[#0E1422] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Detail {rfq.rfqNumber}
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#0E1422]">
            {isRevision ? "Revisi Penawaran" : "Form Penawaran"}
          </span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#2862E0] bg-[#EFF4FE] px-2 py-0.5 rounded-[2px]">
                {rfq.rfqNumber}
              </span>
              <span className="font-mono text-[11px] bg-[#F1F3F5] text-[#374151] px-2 py-0.5 rounded-[2px]">
                Mode {rfq.allocationMode}
              </span>
              {existing && (
                <StatusBadge status={existing.status}>
                  {existing.status} · v{existing.version}
                </StatusBadge>
              )}
            </div>
            <PageHeader
              className="border-b-0 pb-0"
              category={
                isRevision
                  ? "Revisi Penawaran Mitra"
                  : "Formulir Penawaran Terstruktur"
              }
              title={rfq.title}
              description={`${rfq.industryOrgName} (${rfq.industryOrgCity}) · Target kirim: ${new Date(
                rfq.targetDeliveryDate
              ).toLocaleDateString("id-ID", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}`}
            />
          </div>

          <div className="bg-[#FAFBFC] border border-[#E5E7EB] rounded-[4px] px-4 py-3 text-left md:text-right shrink-0">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#5B6475] block">
              Tenggat Penawaran
            </span>
            <span
              className={`font-mono text-sm font-semibold flex items-center md:justify-end gap-1 ${
                isDeadlinePassed ? "text-[#DC2626]" : "text-[#0E1422]"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {new Date(rfq.quotationDeadline).toLocaleDateString("id-ID", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
        </div>

        {/* Guard Alerts */}
        {!isVerified && (
          <div className="rounded-[4px] border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-xs text-[#B91C1C] flex items-start gap-2">
            <Lock className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <strong>Akun belum terverifikasi (Q-01):</strong> Hanya akun UMKM
              berstatus <strong>VERIFIED</strong> yang dapat mengirim penawaran.
              Lengkapi dokumen legalitas di halaman Profil UMKM.
            </div>
          </div>
        )}

        {isDeadlinePassed && (
          <div className="rounded-[4px] border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-xs text-[#B91C1C] flex items-start gap-2">
            <Lock className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <strong>Tenggat penawaran telah lewat (BR-12 / Q-05):</strong>{" "}
              Penawaran untuk RFQ ini terkunci dan tidak dapat dikirim atau
              diubah lagi.
            </div>
          </div>
        )}

        {isFinalized && existing && (
          <div className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-4 text-xs text-[#5B6475]">
            Penawaran ini berstatus <strong>{existing.status}</strong> dan sudah
            tidak dapat diubah.
          </div>
        )}
      </div>

      {/* 2. Konten Utama 2 Kolom */}
      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[#E5E7EB]">
        {/* Kolom Form (8/12) */}
        <div className="xl:col-span-8 p-6 space-y-8 min-w-0">
          {/* A. Penawaran Item (Mode TUNGGAL) */}
          {rfq.allocationMode === "TUNGGAL" && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                <h2 className="font-heading text-base font-semibold text-[#0E1422] flex items-center gap-2">
                  <Package className="h-4 w-4 text-[#2862E0]" />
                  1. Harga per Item (Mode TUNGGAL)
                </h2>
                <span className="font-mono text-xs text-[#5B6475]">
                  {rfq.items.length} item
                </span>
              </div>

              <div className="space-y-4">
                {rfq.items.map((item, idx) => {
                  const row = itemRows[idx];
                  const unitPriceNum = Math.max(
                    0,
                    Math.round(Number(row.unitPrice) || 0)
                  );
                  const subtotal = unitPriceNum * item.totalQuantity;

                  return (
                    <div
                      key={item.id}
                      className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-4 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] font-semibold text-[#2862E0]">
                            Item #{idx + 1}
                          </span>
                          <h3 className="text-sm font-semibold text-[#0E1422]">
                            {item.name}
                          </h3>
                          <p className="text-xs text-[#5B6475]">
                            Permintaan: {item.fabricType} · {item.color} ·{" "}
                            {item.totalQuantity} pcs
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-[10px] uppercase text-[#5B6475] block">
                            Subtotal Item
                          </span>
                          <span className="font-mono text-sm font-bold text-[#0E1422]">
                            {formatRupiah(subtotal)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block font-semibold text-[#0E1422] mb-1">
                            Harga Satuan (Rp / pcs) *
                          </label>
                          <input
                            type="number"
                            min={0}
                            disabled={isReadOnly}
                            value={row.unitPrice}
                            onChange={(e) =>
                              setItemRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, unitPrice: e.target.value }
                                    : r
                                )
                              )
                            }
                            placeholder="Contoh: 118000"
                            className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422] disabled:bg-[#F1F3F5]"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-[#0E1422] mb-1">
                            Status Spesifikasi Bahan *
                          </label>
                          <select
                            disabled={isReadOnly}
                            value={row.materialStatus}
                            onChange={(e) => {
                              const nextStatus = e.target.value as
                                "SESUAI" | "ALTERNATIF";
                              setItemRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        materialStatus: nextStatus,
                                        offeredMaterial:
                                          nextStatus === "SESUAI"
                                            ? item.fabricType
                                            : r.offeredMaterial,
                                        offeredDecoration:
                                          nextStatus === "SESUAI"
                                            ? (item.decorationType ?? "")
                                            : r.offeredDecoration,
                                      }
                                    : r
                                )
                              );
                            }}
                            className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 text-xs text-[#0E1422] disabled:bg-[#F1F3F5]"
                          >
                            <option value="SESUAI">
                              Sesuai Spesifikasi RFQ (Terkunci)
                            </option>
                            <option value="ALTERNATIF">
                              Ajukan Alternatif / Negosiasi Bahan
                            </option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-[#0E1422] mb-1">
                            Bahan yang Ditawarkan *
                          </label>
                          <input
                            type="text"
                            disabled={
                              isReadOnly || row.materialStatus === "SESUAI"
                            }
                            value={row.offeredMaterial}
                            onChange={(e) =>
                              setItemRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, offeredMaterial: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 text-xs text-[#0E1422] disabled:bg-[#F1F3F5] disabled:text-[#5B6475]"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-[#0E1422] mb-1">
                            Dekorasi (Opsional)
                          </label>
                          <input
                            type="text"
                            disabled={
                              isReadOnly || row.materialStatus === "SESUAI"
                            }
                            value={row.offeredDecoration}
                            onChange={(e) =>
                              setItemRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        offeredDecoration: e.target.value,
                                      }
                                    : r
                                )
                              )
                            }
                            placeholder="Bordir / sablon / polos"
                            className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 text-xs text-[#0E1422] disabled:bg-[#F1F3F5] disabled:text-[#5B6475]"
                          />
                        </div>

                        {row.materialStatus === "ALTERNATIF" && (
                          <div className="sm:col-span-2 rounded-[4px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                            Anda mengajukan{" "}
                            <strong>alternatif / negosiasi bahan</strong>. Jika
                            perubahan bahan atau kapasitas disepakati, pembeli
                            Industri dapat menerbitkan{" "}
                            <strong>RFQ Undangan baru</strong> khusus untuk
                            penawaran Anda.
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* B. Penawaran Mode LOT (PBI-149) */}
          {rfq.allocationMode === "LOT" && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                <h2 className="font-heading text-base font-semibold text-[#0E1422] flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#2862E0]" />
                  1. Pilih & Tawar Lot (Maksimal {rfq.maxLotsPerUmkm} lot/UMKM)
                </h2>
                <span className="font-mono text-xs text-[#5B6475]">
                  Dipilih: {selectedLotRows.length} / {rfq.maxLotsPerUmkm}
                </span>
              </div>

              {lotLimitWarning && (
                <div className="rounded-[4px] border border-[#D97706]/30 bg-[#FEF3C7] p-3 text-xs text-[#92400E] flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{lotLimitWarning}</span>
                </div>
              )}

              <div className="space-y-4">
                {rfq.lots.map((lot, idx) => {
                  const row = lotRows[idx];
                  const isLotClosed = lot.status !== "OPEN";
                  const priceNum = Math.max(
                    0,
                    Math.round(Number(row.unitPrice) || 0)
                  );
                  const lotSubtotal = row.selected
                    ? priceNum * lot.qtyTotal
                    : 0;

                  return (
                    <div
                      key={lot.id}
                      className={`rounded-[4px] border p-4 space-y-4 transition-colors ${
                        isLotClosed
                          ? "border-[#E5E7EB] bg-[#F3F4F6]/70 opacity-75"
                          : row.selected
                            ? "border-[#2862E0] bg-[#EFF4FE]/40"
                            : "border-[#E5E7EB] bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          className={`flex items-center gap-2.5 ${
                            isLotClosed
                              ? "cursor-not-allowed"
                              : "cursor-pointer"
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={isReadOnly || isLotClosed}
                            checked={row.selected && !isLotClosed}
                            onChange={() => {
                              if (!isLotClosed) toggleLotSelection(lot.id);
                            }}
                            className="h-4 w-4 accent-[#2862E0] disabled:cursor-not-allowed"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#0E1422]">
                                Lot {lot.name}
                              </span>
                              <span className="font-mono text-xs text-[#5B6475]">
                                {lot.qtyTotal} pcs
                              </span>
                              {isLotClosed && (
                                <span className="rounded-[2px] bg-[#DCFCE7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#15803D]">
                                  Sudah Ditetapkan ({lot.status})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#5B6475]">
                              {lot.sizes
                                .map((s) => `${s.size}:${s.quantity}`)
                                .join(" · ")}
                            </div>
                          </div>
                        </label>
                        <div className="text-right">
                          <span className="font-mono text-[10px] uppercase text-[#5B6475] block">
                            Subtotal Lot
                          </span>
                          <span className="font-mono text-sm font-bold text-[#0E1422]">
                            {formatRupiah(lotSubtotal)}
                          </span>
                        </div>
                      </div>

                      {row.selected && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#E5E7EB]">
                          <div>
                            <label className="block font-semibold text-[#0E1422] mb-1">
                              Harga Satuan Lot (Rp / pcs) *
                            </label>
                            <input
                              type="number"
                              min={0}
                              disabled={isReadOnly}
                              value={row.unitPrice}
                              onChange={(e) =>
                                setLotRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, unitPrice: e.target.value }
                                      : r
                                  )
                                )
                              }
                              placeholder="Contoh: 112000"
                              className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422]"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-[#0E1422] mb-1">
                              Lead Time Lot (hari) *
                            </label>
                            <input
                              type="number"
                              min={1}
                              disabled={isReadOnly}
                              value={row.leadTimeDays}
                              onChange={(e) =>
                                setLotRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, leadTimeDays: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422]"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-[#0E1422] mb-1">
                              Kapasitas Dialokasikan (pcs) *
                            </label>
                            <input
                              type="number"
                              min={0}
                              disabled={isReadOnly || rfq.items.length > 1}
                              value={row.allocatedCapacity}
                              onChange={(e) =>
                                setLotRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          allocatedCapacity: e.target.value,
                                        }
                                      : r
                                  )
                                )
                              }
                              className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422] disabled:bg-[#F1F3F5] disabled:text-[#5B6475]"
                            />
                            {rfq.items.length > 1 && (
                              <p className="mt-1 text-[10px] text-[#5B6475]">
                                Otomatis dijumlahkan dari rincian kapasitas per
                                item di bawah.
                              </p>
                            )}
                          </div>

                          {rfq.items.length > 1 && (
                            <div className="sm:col-span-2 rounded-[4px] border border-[#E5E7EB] bg-white p-3 space-y-2">
                              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5B6475] block">
                                Rincian Kapasitas per Item dalam Lot {lot.name}
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {rfq.items.map((it, itemIdx) => {
                                  const lotItemQty = lot.sizes
                                    .filter((s) => s.rfqItemId === it.id)
                                    .reduce((sum, s) => sum + s.quantity, 0);
                                  const val =
                                    lotItemCapacities[lot.id]?.[it.id] ??
                                    String(lotItemQty);
                                  return (
                                    <label
                                      key={it.id}
                                      className="block space-y-1 text-[11px]"
                                    >
                                      <span className="font-medium text-[#0E1422] block truncate">
                                        Item #{itemIdx + 1}: {it.name} (target{" "}
                                        {lotItemQty} pcs)
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        disabled={isReadOnly}
                                        value={val}
                                        onChange={(e) => {
                                          const nextVal = e.target.value;
                                          const nextForLot = {
                                            ...(lotItemCapacities[lot.id] ??
                                              {}),
                                            [it.id]: nextVal,
                                          };
                                          setLotItemCapacities((prev) => ({
                                            ...prev,
                                            [lot.id]: nextForLot,
                                          }));
                                          const totalCap = Object.values(
                                            nextForLot
                                          ).reduce(
                                            (s, v) =>
                                              s + Math.max(0, Number(v) || 0),
                                            0
                                          );
                                          setLotRows((prev) =>
                                            prev.map((r, i) =>
                                              i === idx
                                                ? {
                                                    ...r,
                                                    allocatedCapacity:
                                                      String(totalCap),
                                                  }
                                                : r
                                            )
                                          );
                                        }}
                                        className="w-full h-8 rounded-[4px] border border-[#8B93A1] bg-white px-2.5 font-mono text-xs text-[#0E1422]"
                                      />
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div>
                            <label className="block font-semibold text-[#0E1422] mb-1">
                              Sumber Bahan *
                            </label>
                            <select
                              disabled={isReadOnly}
                              value={row.materialSourceType}
                              onChange={(e) =>
                                setLotRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          materialSourceType: e.target.value,
                                        }
                                      : r
                                  )
                                )
                              }
                              className="w-full h-9 rounded-[4px] border border-[#8B93A1] bg-white px-3 text-xs text-[#0E1422]"
                            >
                              {MATERIAL_SOURCE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block font-semibold text-[#0E1422] mb-1">
                              Kode Kain / Nama Pemasok (Opsional)
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={row.materialSourceDetail}
                              onChange={(e) =>
                                setLotRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          materialSourceDetail: e.target.value,
                                        }
                                      : r
                                  )
                                )
                              }
                              placeholder="Contoh: KTC-140 / Distributor Kain Bandung"
                              className="w-full h-9 rounded-[4px] border border-[#8B93A1] bg-white px-3 text-xs text-[#0E1422]"
                            />
                          </div>

                          <label className="flex items-center gap-2 text-xs text-[#0E1422] cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isReadOnly}
                              checked={row.willingEqualPrice}
                              onChange={(e) =>
                                setLotRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          willingEqualPrice: e.target.checked,
                                        }
                                      : r
                                  )
                                )
                              }
                              className="h-3.5 w-3.5 accent-[#2862E0]"
                            />
                            Bersedia harga disamakan antar-lot
                          </label>

                          <label className="flex items-center gap-2 text-xs text-[#0E1422] cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isReadOnly}
                              checked={row.willingExtraLot}
                              onChange={(e) =>
                                setLotRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          willingExtraLot: e.target.checked,
                                        }
                                      : r
                                  )
                                )
                              }
                              className="h-3.5 w-3.5 accent-[#2862E0]"
                            />
                            Bersedia mengambil lot tambahan (backup)
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* C. Biaya Tambahan Dinamis */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <h2 className="font-heading text-base font-semibold text-[#0E1422]">
                2. Biaya Tambahan (Opsional)
              </h2>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setExtraCosts((prev) => [
                      ...prev,
                      { name: "", amount: "", unit: "SEKALI" },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2862E0] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Biaya
                </button>
              )}
            </div>

            {extraCosts.length === 0 ? (
              <p className="text-xs text-[#5B6475]">
                Belum ada biaya tambahan (contoh: setup bordir, ongkir, uji
                lab). Klik <strong>+ Tambah Biaya</strong> jika diperlukan.
              </p>
            ) : (
              <div className="space-y-2.5">
                {extraCosts.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={row.name}
                      onChange={(e) =>
                        setExtraCosts((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, name: e.target.value } : c
                          )
                        )
                      }
                      placeholder="Nama biaya (mis. Setup bordir)"
                      className="sm:col-span-5 rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 text-xs text-[#0E1422]"
                    />
                    <input
                      type="number"
                      min={0}
                      disabled={isReadOnly}
                      value={row.amount}
                      onChange={(e) =>
                        setExtraCosts((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, amount: e.target.value } : c
                          )
                        )
                      }
                      placeholder="Nominal Rp"
                      className="sm:col-span-3 rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422]"
                    />
                    <select
                      disabled={isReadOnly}
                      value={row.unit}
                      onChange={(e) =>
                        setExtraCosts((prev) =>
                          prev.map((c, i) =>
                            i === idx
                              ? {
                                  ...c,
                                  unit: e.target.value as "SEKALI" | "PER_PCS",
                                }
                              : c
                          )
                        )
                      }
                      className="sm:col-span-3 rounded-[4px] border border-[#8B93A1] bg-white px-2.5 py-2 text-xs text-[#0E1422]"
                    >
                      <option value="SEKALI">Sekali</option>
                      <option value="PER_PCS">Per pcs</option>
                    </select>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          setExtraCosts((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Hapus biaya tambahan"
                        className="sm:col-span-1 inline-flex items-center justify-center p-2 text-[#DC2626] hover:bg-[#FEF2F2] rounded-[4px]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* D. Jadwal, Kapasitas & Komersial */}
          <section className="space-y-4">
            <h2 className="font-heading text-base font-semibold text-[#0E1422] border-b border-[#E5E7EB] pb-2">
              3. Jadwal, Kapasitas & Ketentuan Komersial
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {rfq.allocationMode === "TUNGGAL" && (
                <>
                  <div>
                    <label className="block font-semibold text-[#0E1422] mb-1">
                      Lead Time Produksi (hari) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      disabled={isReadOnly}
                      value={leadTimeDays}
                      onChange={(e) => setLeadTimeDays(e.target.value)}
                      className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#0E1422] mb-1">
                      Kapasitas Dialokasikan (pcs) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={isReadOnly}
                      value={allocatedCapacity}
                      onChange={(e) => setAllocatedCapacity(e.target.value)}
                      className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Tanggal Sanggup Kirim *
                </label>
                <input
                  type="date"
                  disabled={isReadOnly}
                  value={fulfillableDate}
                  onChange={(e) => setFulfillableDate(e.target.value)}
                  className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Masa Berlaku Penawaran *
                </label>
                <input
                  type="date"
                  disabled={isReadOnly}
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 font-mono text-xs text-[#0E1422]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Penanggung Ongkos Kirim
                </label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={shippingBearer}
                  onChange={(e) => setShippingBearer(e.target.value)}
                  className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 text-xs text-[#0E1422]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Kebijakan Reject / Garansi Cacat
                </label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={rejectPolicy}
                  onChange={(e) => setRejectPolicy(e.target.value)}
                  className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 text-xs text-[#0E1422]"
                />
              </div>

              <label className="sm:col-span-2 flex items-center gap-2 text-xs text-[#0E1422] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={includePpn}
                  onChange={(e) => setIncludePpn(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#2862E0]"
                />
                Harga sudah termasuk PPN
              </label>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Catatan Tambahan Penawaran (Opsional)
                </label>
                <textarea
                  rows={3}
                  disabled={isReadOnly}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Informasi tambahan mengenai bahan, jadwal pengerjaan, atau skema sampel..."
                  className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-2 text-xs text-[#0E1422]"
                />
              </div>
            </div>

            {isLeadTimeOverTarget && (
              <div className="rounded-[4px] border border-[#D97706]/30 bg-[#FEF3C7] p-3 text-xs text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Peringatan (Q-06): Lead time ({effectiveLeadTime} hari)
                  melewati target RFQ ({rfq.targetLeadTimeDays} hari). Anda
                  tetap dapat mengirim penawaran.
                </span>
              </div>
            )}

            {isOverCommitted && (
              <div className="rounded-[4px] border border-[#D97706]/30 bg-[#FEF3C7] p-3 text-xs text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Peringatan komitmen berlebih (Q-08): Total kapasitas terpakai{" "}
                  <strong>{projectedCapacityUsage} pcs</strong> dari kapasitas
                  bulanan <strong>{monthlyCapacity} pcs</strong> (
                  <strong>{projectedCapacityPct}%</strong>). Anda tetap dapat
                  mengirim penawaran, namun akan ditandai ke pembeli.
                </span>
              </div>
            )}
          </section>

          {/* E. Matriks Kesesuaian Persyaratan (Q-06 / 7.4.3) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
              <h2 className="font-heading text-base font-semibold text-[#0E1422] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#2862E0]" />
                4. Matriks Kesesuaian Persyaratan
              </h2>
              <span className="font-mono text-xs font-semibold bg-[#EFF4FE] text-[#2862E0] px-2 py-0.5 rounded-[2px]">
                {complianceSummary.sesuaiCount} dari{" "}
                {complianceSummary.totalCount} ({complianceSummary.percent}%)
              </span>
            </div>

            {rfq.requirements.length === 0 ? (
              <p className="text-xs text-[#5B6475]">
                RFQ ini tidak memiliki persyaratan khusus tambahan (kesesuaian
                otomatis 100%).
              </p>
            ) : (
              <div className="space-y-3">
                {rfq.requirements.map((req, idx) => {
                  const row = compliances[idx];
                  const isMandatoryFail =
                    req.isMandatory && row.answer === "TIDAK_SESUAI";
                  const needsNote =
                    row.answer === "ALTERNATIF" ||
                    row.answer === "TIDAK_SESUAI";

                  return (
                    <div
                      key={req.id}
                      className={`rounded-[4px] border p-4 space-y-2.5 text-xs ${
                        isMandatoryFail
                          ? "border-[#DC2626] bg-[#FEF2F2]"
                          : "border-[#E5E7EB] bg-[#FAFBFC]"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#0E1422]">
                              {req.description}
                            </span>
                            <span
                              className={`inline-block font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] ${
                                req.isMandatory
                                  ? "bg-[#FEE2E2] text-[#B91C1C]"
                                  : "bg-[#EFF4FE] text-[#2862E0]"
                              }`}
                            >
                              {req.isMandatory ? "Wajib" : "Opsional"}
                            </span>
                          </div>
                          <span className="block font-mono text-[10px] text-[#5B6475]">
                            Tipe: {req.type}
                          </span>
                        </div>

                        <select
                          disabled={isReadOnly}
                          value={row.answer}
                          onChange={(e) =>
                            setCompliances((prev) =>
                              prev.map((c, i) =>
                                i === idx
                                  ? {
                                      ...c,
                                      answer: e.target
                                        .value as ComplianceAnswer,
                                    }
                                  : c
                              )
                            )
                          }
                          className="rounded-[4px] border border-[#8B93A1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0E1422]"
                        >
                          <option value="SESUAI">Sesuai</option>
                          <option value="ALTERNATIF">Alternatif</option>
                          <option value="TIDAK_SESUAI">Tidak Sesuai</option>
                        </select>
                      </div>

                      {needsNote && (
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0E1422] mb-1">
                            Penjelasan Alternatif / Alasan *
                          </label>
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={row.notes}
                            onChange={(e) =>
                              setCompliances((prev) =>
                                prev.map((c, i) =>
                                  i === idx
                                    ? { ...c, notes: e.target.value }
                                    : c
                                )
                              )
                            }
                            placeholder="Jelaskan spesifikasi alternatif atau alasan..."
                            className="w-full rounded-[4px] border border-[#8B93A1] bg-white px-3 py-1.5 text-xs text-[#0E1422]"
                          />
                        </div>
                      )}

                      {isMandatoryFail && (
                        <p className="text-[11px] font-semibold text-[#B91C1C]">
                          Syarat wajib RFQ tidak boleh dijawab Tidak Sesuai.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Kolom Ringkasan Kanan (4/12 Sticky) */}
        <div className="xl:col-span-4 p-6 space-y-5 bg-[#FAFBFC] min-w-0">
          <div className="rounded-[4px] border border-[#E5E7EB] bg-white p-5 space-y-4">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475] block">
              Ringkasan Penawaran
            </span>

            <div className="space-y-2.5 text-xs divide-y divide-[#E5E7EB]">
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[#5B6475] whitespace-nowrap">
                  Total Kuantitas
                </span>
                <span className="font-mono font-semibold text-[#0E1422] whitespace-nowrap tabular-nums">
                  {totalQty} pcs
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2.5">
                <span className="text-[#5B6475] whitespace-nowrap">
                  Subtotal {rfq.allocationMode === "LOT" ? "Lot" : "Item"}
                </span>
                <span className="font-mono font-semibold text-[#0E1422] whitespace-nowrap tabular-nums">
                  {formatRupiah(itemsSubtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2.5">
                <span className="text-[#5B6475] whitespace-nowrap">
                  Biaya Tambahan
                </span>
                <span className="font-mono font-semibold text-[#0E1422] whitespace-nowrap tabular-nums">
                  {formatRupiah(extraCostsSubtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2.5">
                <span className="text-[#5B6475] whitespace-nowrap">
                  Kesesuaian
                </span>
                <span className="font-mono font-semibold text-[#0E1422] whitespace-nowrap tabular-nums">
                  {complianceSummary.sesuaiCount}/{complianceSummary.totalCount}{" "}
                  ({complianceSummary.percent}%)
                </span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pt-3">
                <span className="font-semibold text-[#0E1422] whitespace-nowrap">
                  Total Penawaran
                </span>
                <span className="font-mono text-lg font-bold text-[#2862E0] whitespace-nowrap tabular-nums">
                  {formatRupiah(totalAmount)}
                </span>
              </div>
            </div>

            {/* Kapasitas Q-08 */}
            <div className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-3 text-[11px] space-y-1">
              <div className="flex justify-between">
                <span className="text-[#5B6475]">Kapasitas bulanan:</span>
                <span className="font-mono font-semibold text-[#0E1422]">
                  {monthlyCapacity} pcs
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6475]">Komitmen aktif lain:</span>
                <span className="font-mono font-semibold text-[#0E1422]">
                  {existingActiveCommitment} pcs
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6475]">Proyeksi terpakai:</span>
                <span
                  className={`font-mono font-semibold ${
                    isOverCommitted ? "text-[#B45309]" : "text-[#15803D]"
                  }`}
                >
                  {projectedCapacityUsage} pcs (
                  {monthlyCapacity > 0 ? `${projectedCapacityPct}%` : "-"})
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-[4px] border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs font-medium text-[#B91C1C]">
                {errorMsg}
              </div>
            )}

            {warnings.length > 0 && (
              <div className="rounded-[4px] border border-[#D97706]/30 bg-[#FEF3C7] p-3 text-xs text-[#92400E] space-y-1">
                {warnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {successMsg && (
              <div className="rounded-[4px] border border-[#15803D]/30 bg-[#DCFCE7] p-3 text-xs text-[#166534] space-y-2">
                <p className="flex items-start gap-1.5 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </p>
                <Link
                  href="/umkm/penawaran"
                  className="inline-block font-semibold underline"
                >
                  Lihat di Penawaran Saya →
                </Link>
              </div>
            )}

            {!isReadOnly && (
              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  disabled={submitting !== null}
                  onClick={() => handleSubmit("SUBMIT")}
                  className="w-full rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white hover:bg-[#2858B8]"
                >
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                  {submitting === "SUBMIT"
                    ? "Mengirim..."
                    : isRevision
                      ? "Kirim Revisi Penawaran"
                      : "Kirim Penawaran"}
                </Button>

                {!isRevision && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={submitting !== null}
                    onClick={() => handleSubmit("DRAFT")}
                    className="w-full rounded-[4px] text-xs font-semibold"
                  >
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                    {submitting === "DRAFT" ? "Menyimpan..." : "Simpan Draft"}
                  </Button>
                )}
              </div>
            )}

            <p className="text-[11px] text-[#5B6475] leading-relaxed">
              Penawaran Anda bersifat rahasia dan hanya dapat dilihat oleh
              organisasi Anda dan perusahaan industri pemilik RFQ.
            </p>
          </div>
        </div>
      </div>

      {/* Modal Pop-up Hasil Kirim / Validasi */}
      {resultModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <div className="flex items-start gap-3">
              {resultModal.kind === "success" ? (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#DCFCE7] text-[#15803D]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#FEE2E2] text-[#B91C1C]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              )}
              <div className="space-y-1 min-w-0">
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  {resultModal.title}
                </h3>
                <p className="text-xs text-[#5B6475] leading-relaxed">
                  {resultModal.message}
                </p>
              </div>
            </div>

            {resultModal.details && resultModal.details.length > 0 && (
              <div className="rounded-[4px] border border-[#D97706]/30 bg-[#FEF3C7] p-3 text-xs text-[#92400E] space-y-1">
                {resultModal.details.map((d, i) => (
                  <p key={i}>• {d}</p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7EB] pt-4">
              {resultModal.kind === "success" ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setResultModal(null)}
                    className="rounded-[4px] text-xs"
                  >
                    Tutup
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    asChild
                    className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
                  >
                    <Link href="/umkm/penawaran">
                      Lihat di Penawaran Saya →
                    </Link>
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setResultModal(null)}
                  className="rounded-[4px] bg-[#0E1422] text-xs font-semibold text-white"
                >
                  Perbaiki Sekarang
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
