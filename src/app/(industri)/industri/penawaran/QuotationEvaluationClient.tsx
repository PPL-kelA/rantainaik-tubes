"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertTriangle,
  Building2,
  ShieldCheck,
  RotateCcw,
  Check,
  Layers,
  FlaskConical,
  Star,
  Send,
  Scissors,
} from "lucide-react";
import { Button, PageHeader, SearchBar, StatusBadge } from "@/components/ui";
import {
  offerOpenLotAction,
  publishOrderFromAwardAction,
  rejectQuotationAction,
  requestRevisionAction,
  requestSampleAction,
  setLotAwardAction,
  splitLotAction,
  toggleShortlistAction,
} from "@/modules/quotations/evaluation-actions";

export interface QuotationEvaluationLotOption {
  rfqLotId: string;
  lotName: string;
  qtyTotal: number;
  unitPrice: number;
  status: string;
  sampleStatus: string | null;
}

export interface QuotationEvaluationItem {
  id: string;
  quotationNumber: string;
  rfqId: string;
  rfqNumber: string;
  rfqTitle: string;
  allocationMode: string;
  needSample?: boolean;
  umkmOrg: {
    id: string;
    name: string;
    city: string;
    province: string;
    readinessScore: number;
    readinessTier: string;
    isVerified: boolean;
  };
  unitPrice: number;
  totalPrice: number;
  offeredQuantity: number;
  leadTimeDays: number;
  rfqTargetLeadTime: number;
  compliancePercent?: number;
  evaluationScore?: number;
  capacityCommitmentPercent: number;
  status: "SUBMITTED" | "REVISION_REQUESTED" | "ACCEPTED" | "REJECTED";
  rawStatus?: string;
  revisionNote?: string | null;
  hasRevisionRoundUsed?: boolean;
  sampleOffered: boolean;
  sampleStatus?: string | null;
  shortlisted?: boolean;
  orderId?: string | null;
  orderNumber?: string | null;
  lots?: QuotationEvaluationLotOption[];
  submittedAt: string;
}

export interface OpenLotSummary {
  id: string;
  rfqId: string;
  rfqNumber: string;
  rfqTitle: string;
  name: string;
  qtyTotal: number;
}

interface QuotationEvaluationClientProps {
  quotations: QuotationEvaluationItem[];
  openLotsByRfq?: Record<string, OpenLotSummary[]>;
  companyName: string;
}

type TabStatus =
  "ALL" | "SUBMITTED" | "REVISION_REQUESTED" | "ACCEPTED" | "REJECTED";

export function QuotationEvaluationClient({
  quotations: initialQuotations,
  openLotsByRfq = {},
}: QuotationEvaluationClientProps) {
  const router = useRouter();
  const [quotations, setQuotations] =
    useState<QuotationEvaluationItem[]>(initialQuotations);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<TabStatus>("ALL");
  const [selectedRfqFilter, setSelectedRfqFilter] = useState<string>("ALL");

  const [revisionModalItem, setRevisionModalItem] =
    useState<QuotationEvaluationItem | null>(null);
  const [revisionNoteInput, setRevisionNoteInput] = useState("");
  const [rejectTarget, setRejectTarget] =
    useState<QuotationEvaluationItem | null>(null);
  const [lotAwardTarget, setLotAwardTarget] =
    useState<QuotationEvaluationItem | null>(null);
  const [selectedLotId, setSelectedLotId] = useState<string>("");
  const [offerLotTarget, setOfferLotTarget] =
    useState<QuotationEvaluationItem | null>(null);
  const [offerTargetLotId, setOfferTargetLotId] = useState<string>("");
  const [offerNote, setOfferNote] = useState<string>("");
  const [splitTarget, setSplitTarget] = useState<OpenLotSummary | null>(null);
  const [splitName1, setSplitName1] = useState("");
  const [splitName2, setSplitName2] = useState("");
  const [splitShare, setSplitShare] = useState(50);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const uniqueRfqs = Array.from(
    new Set(quotations.map((q) => q.rfqNumber))
  ).map((rfqNumber) => {
    const item = quotations.find((q) => q.rfqNumber === rfqNumber);
    return { rfqNumber, rfqTitle: item?.rfqTitle || "" };
  });

  const filtered = quotations.filter((item) => {
    const q = searchTerm.toLowerCase().trim();
    const matchSearch =
      !q ||
      item.quotationNumber.toLowerCase().includes(q) ||
      item.rfqNumber.toLowerCase().includes(q) ||
      item.rfqTitle.toLowerCase().includes(q) ||
      item.umkmOrg.name.toLowerCase().includes(q) ||
      item.umkmOrg.city.toLowerCase().includes(q);
    if (!matchSearch) return false;
    if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
    if (selectedRfqFilter !== "ALL" && item.rfqNumber !== selectedRfqFilter)
      return false;
    return true;
  });

  const countByStatus = {
    ALL: quotations.length,
    SUBMITTED: quotations.filter((q) => q.status === "SUBMITTED").length,
    REVISION_REQUESTED: quotations.filter(
      (q) => q.status === "REVISION_REQUESTED"
    ).length,
    ACCEPTED: quotations.filter((q) => q.status === "ACCEPTED").length,
    REJECTED: quotations.filter((q) => q.status === "REJECTED").length,
  };

  const handleToggleShortlist = async (item: QuotationEvaluationItem) => {
    setBusyId(item.id);
    const shortlisted = !item.shortlisted;
    const result = await toggleShortlistAction({
      rfqId: item.rfqId,
      rfqLotId: null,
      quotationId: item.id,
      umkmOrgId: item.umkmOrg.id,
      shortlisted,
    });
    setBusyId(null);
    if (!result.success) {
      setActionNotice({
        kind: "error",
        text: result.error ?? "Gagal mengubah shortlist.",
      });
      return;
    }
    setQuotations((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, shortlisted } : q))
    );
    setActionNotice({
      kind: "success",
      text: shortlisted
        ? `${item.umkmOrg.name} ditambahkan ke shortlist.`
        : `${item.umkmOrg.name} dihapus dari shortlist.`,
    });
    router.refresh();
  };

  const handleRequestRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionModalItem || !revisionNoteInput.trim()) return;
    setBusyId(revisionModalItem.id);
    const result = await requestRevisionAction({
      rfqId: revisionModalItem.rfqId,
      quotationId: revisionModalItem.id,
      revisionNote: revisionNoteInput.trim(),
    });
    setBusyId(null);

    if (!result.success) {
      setActionNotice({
        kind: "error",
        text: result.error ?? "Gagal mengirim permintaan revisi.",
      });
      setRevisionModalItem(null);
      return;
    }

    setQuotations((prev) =>
      prev.map((q) =>
        q.id === revisionModalItem.id
          ? {
              ...q,
              status: "REVISION_REQUESTED",
              revisionNote: revisionNoteInput.trim(),
              hasRevisionRoundUsed: true,
            }
          : q
      )
    );
    setActionNotice({
      kind: "success",
      text: `Permintaan revisi resmi berhasil dikirim ke ${revisionModalItem.umkmOrg.name} (tenggat 2×24 jam).`,
    });
    setRevisionModalItem(null);
    setRevisionNoteInput("");
    router.refresh();
  };

  const handleRequestSample = async (
    item: QuotationEvaluationItem,
    rfqLotId?: string | null
  ) => {
    setBusyId(item.id);
    const result = await requestSampleAction({
      rfqId: item.rfqId,
      rfqLotId: rfqLotId ?? null,
      quotationId: item.id,
      deadlineDays: 7,
    });
    setBusyId(null);
    if (!result.success) {
      setActionNotice({
        kind: "error",
        text: result.error ?? "Gagal meminta sampel.",
      });
      return;
    }
    setQuotations((prev) =>
      prev.map((q) =>
        q.id === item.id
          ? {
              ...q,
              sampleOffered: true,
              sampleStatus: "REQUESTED",
              lots: q.lots?.map((l) =>
                l.rfqLotId === rfqLotId
                  ? { ...l, sampleStatus: "REQUESTED" }
                  : l
              ),
            }
          : q
      )
    );
    setActionNotice({
      kind: "success",
      text: `Permintaan sampel dikirim ke ${item.umkmOrg.name}. Pantau di menu Sampel.`,
    });
    router.refresh();
  };

  const handleAcceptQuotation = async (
    item: QuotationEvaluationItem,
    rfqLotId?: string
  ) => {
    if (item.allocationMode === "LOT" && !rfqLotId) {
      const firstLot = item.lots?.[0]?.rfqLotId ?? "";
      setSelectedLotId(firstLot);
      setLotAwardTarget(item);
      return;
    }

    setBusyId(item.id);
    const result = await setLotAwardAction({
      rfqId: item.rfqId,
      rfqLotId,
      quotationId: item.id,
      status: "WON",
    });
    setBusyId(null);
    setLotAwardTarget(null);

    if (!result.success) {
      setActionNotice({
        kind: "error",
        text: result.error ?? "Gagal menetapkan pemenang.",
      });
      return;
    }

    setQuotations((prev) =>
      prev.map((q) => {
        if (item.allocationMode === "TUNGGAL") {
          if (q.rfqId === item.rfqId) {
            return q.id === item.id
              ? { ...q, status: "ACCEPTED" }
              : { ...q, status: "REJECTED" };
          }
          return q;
        }
        if (q.id === item.id && rfqLotId) {
          return {
            ...q,
            status: "ACCEPTED",
            rawStatus: "ACCEPTED",
            lots: q.lots?.map((l) =>
              l.rfqLotId === rfqLotId ? { ...l, status: "WON" } : l
            ),
          };
        }
        return q;
      })
    );
    setActionNotice({
      kind: "success",
      text:
        item.allocationMode === "LOT"
          ? `Lot berhasil dimenangkan oleh ${item.umkmOrg.name}! Klik "Terbitkan PO & Order" jika ingin langsung membuat order.`
          : `Penawaran dari ${item.umkmOrg.name} ditetapkan sebagai pemenang ${item.rfqNumber}!`,
    });
    router.refresh();
  };

  const handlePublishOrder = async (item: QuotationEvaluationItem) => {
    setBusyId(item.id);
    const result = await publishOrderFromAwardAction(item.rfqId, item.id);
    setBusyId(null);
    if (!result.success) {
      setActionNotice({
        kind: "error",
        text: result.error ?? "Gagal menerbitkan PO / Order.",
      });
      return;
    }
    setQuotations((prev) =>
      prev.map((q) =>
        q.id === item.id
          ? {
              ...q,
              status: "ACCEPTED",
              rawStatus: "ACCEPTED",
              orderId: result.orderId ?? q.orderId,
            }
          : q
      )
    );
    setActionNotice({
      kind: "success",
      text: `PO & Order untuk ${item.rfqNumber} berhasil diterbitkan! Klik "Lihat Rincian PO" untuk membuka detailnya.`,
    });
    router.refresh();
  };

  const confirmRejectQuotation = async () => {
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    const result = await rejectQuotationAction({
      rfqId: rejectTarget.rfqId,
      quotationId: rejectTarget.id,
    });
    setBusyId(null);
    const target = rejectTarget;
    setRejectTarget(null);

    if (!result.success) {
      setActionNotice({
        kind: "error",
        text: result.error ?? "Gagal menolak penawaran.",
      });
      return;
    }

    setQuotations((prev) =>
      prev.map((q) => (q.id === target.id ? { ...q, status: "REJECTED" } : q))
    );
    setActionNotice({
      kind: "success",
      text: `Penawaran ${target.quotationNumber} telah ditolak.`,
    });
    router.refresh();
  };

  return (
    <div className="w-full space-y-0 divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      {actionNotice && (
        <div
          className={`border-b p-4 text-xs font-medium flex items-center justify-between gap-3 ${
            actionNotice.kind === "success"
              ? "bg-[#DCFCE7] border-[#15803D]/20 text-[#166534]"
              : "bg-[#FEF2F2] border-[#DC2626]/20 text-[#B91C1C]"
          }`}
        >
          <div className="flex items-center gap-2">
            {actionNotice.kind === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{actionNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main PageHeader */}
      <div className="p-6">
        <PageHeader
          className="border-b-0 pb-0"
          category="Evaluasi Tender & Rekomendasi Seleksi"
          title="Evaluasi Penawaran Masuk (Quotations)"
          description="Bandingkan proposal harga, kesesuaian syarat, komitmen lead time, dan rekam jejak kesiapan UMKM konveksi."
          actions={
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" asChild>
                <Link
                  href="/industri/sampel"
                  className="flex items-center gap-1.5 text-xs rounded-[4px]"
                >
                  <FlaskConical className="h-4 w-4 text-[#2862E0]" />
                  Sampel
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link
                  href="/industri/rfq"
                  className="flex items-center gap-1.5 text-xs rounded-[4px]"
                >
                  <Layers className="h-4 w-4 text-[#2862E0]" />
                  Katalog RFQ
                </Link>
              </Button>
            </div>
          }
        />

        <div className="mt-5 w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <SearchBar
            placeholder="Cari nomor penawaran, nomor RFQ (mis. RFQ-0007), nama UMKM konveksi, atau kota..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full"
          />
          <div className="shrink-0">
            <select
              value={selectedRfqFilter}
              onChange={(e) => setSelectedRfqFilter(e.target.value)}
              className="h-10 px-3 text-xs bg-white border border-[#8B93A1] rounded-[4px] text-[#0E1422] focus:border-[#2862E0] focus:ring-1 focus:ring-[#2862E0] outline-none"
            >
              <option value="ALL">Semua Tender RFQ</option>
              {uniqueRfqs.map((rfq) => (
                <option key={rfq.rfqNumber} value={rfq.rfqNumber}>
                  {rfq.rfqNumber} - {rfq.rfqTitle.substring(0, 30)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Stat Strip */}
      <div className="grid grid-cols-1 divide-y divide-[#E5E7EB] bg-white sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
        <div className="p-5 bg-white">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475]">
            Total Penawaran Masuk
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {countByStatus.ALL}
          </p>
          <span className="font-mono text-[11px] text-[#5B6475]">
            Dari seluruh tender aktif
          </span>
        </div>

        <div className="p-5 bg-white">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475]">
            Perlu Dievaluasi
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {countByStatus.SUBMITTED}
          </p>
          <span className="font-mono text-[11px] font-medium text-[#2862E0]">
            Proposal baru diterima
          </span>
        </div>

        <div className="p-5 bg-white">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475]">
            Dalam Klarifikasi
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {countByStatus.REVISION_REQUESTED}
          </p>
          <span className="font-mono text-[11px] font-medium text-[#B45309]">
            Menunggu respons UMKM
          </span>
        </div>

        <div className="p-5 bg-white">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475]">
            Penawaran Diterima
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {countByStatus.ACCEPTED}
          </p>
          <span className="font-mono text-[11px] font-medium text-[#15803D]">
            Siap diterbitkan Order & Escrow
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-6 bg-white border-b border-[#E5E7EB] overflow-x-auto">
        <div className="flex items-center gap-6" role="tablist">
          {(
            [
              ["ALL", `Semua Penawaran (${countByStatus.ALL})`],
              ["SUBMITTED", `Perlu Dievaluasi (${countByStatus.SUBMITTED})`],
              [
                "REVISION_REQUESTED",
                `Dalam Klarifikasi (${countByStatus.REVISION_REQUESTED})`,
              ],
              ["ACCEPTED", `Diterima (${countByStatus.ACCEPTED})`],
              ["REJECTED", `Ditolak (${countByStatus.REJECTED})`],
            ] as Array<[TabStatus, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`py-3.5 text-xs transition-colors border-b-2 font-medium whitespace-nowrap ${
                statusFilter === key
                  ? "border-[#2862E0] text-[#0E1422] font-semibold"
                  : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Strip Lot Terbuka (Mode LOT) — Pecah Lot Opsional */}
      {(() => {
        const visibleOpenLots = Object.values(openLotsByRfq)
          .flat()
          .filter(
            (lot) =>
              selectedRfqFilter === "ALL" || lot.rfqNumber === selectedRfqFilter
          );
        if (visibleOpenLots.length === 0) return null;
        return (
          <div className="px-6 py-4 bg-[#FAFBFC] border-b border-[#E5E7EB] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475]">
                Lot Masih Terbuka ({visibleOpenLots.length})
              </span>
              <span className="text-[11px] text-[#5B6475]">
                Pecah lot bila kapasitas terlalu besar untuk 1 UMKM — tiap
                sub-lot tetap punya 1 PO &amp; escrow independen.
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {visibleOpenLots.map((lot) => (
                <div
                  key={lot.id}
                  className="inline-flex items-center gap-2.5 rounded-[4px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono text-[11px] font-semibold text-[#2862E0]">
                      {lot.rfqNumber}
                    </span>
                    <span className="mx-1.5 text-[#D1D5DB]">·</span>
                    <span className="font-semibold text-[#0E1422]">
                      Lot {lot.name}
                    </span>
                    <span className="ml-1.5 font-mono text-[11px] text-[#5B6475]">
                      {lot.qtyTotal} pcs
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={lot.qtyTotal < 2}
                    onClick={() => {
                      setSplitTarget(lot);
                      setSplitName1(`${lot.name}1`);
                      setSplitName2(`${lot.name}2`);
                      setSplitShare(50);
                    }}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#2862E0]/30 bg-[#EFF4FE] px-2 py-1 text-[11px] font-semibold text-[#2862E0] hover:bg-[#DBEAFE] disabled:opacity-40"
                  >
                    <Scissors className="h-3 w-3" />
                    Pecah Lot
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Feed */}
      <div className="divide-y divide-[#E5E7EB]">
        {filtered.length > 0 ? (
          filtered.map((item) => {
            const isLeadTimeOverTarget =
              item.leadTimeDays > item.rfqTargetLeadTime;

            return (
              <div
                key={item.id}
                className="px-6 py-5 space-y-4 transition-colors hover:bg-[#FAFBFC]"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#2862E0] bg-[#EFF4FE] px-2 py-0.5 rounded-[2px]">
                      {item.quotationNumber}
                    </span>
                    <span className="text-xs text-[#8B93A1]">untuk</span>
                    <Link
                      href={`/industri/rfq/${item.rfqId}`}
                      className="font-mono text-xs font-semibold text-[#0E1422] hover:text-[#2862E0]"
                    >
                      {item.rfqNumber}
                    </Link>
                    <span className="text-xs text-[#5B6475] truncate max-w-xs sm:max-w-md">
                      · {item.rfqTitle}
                    </span>
                    {item.shortlisted && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 rounded-[2px]">
                        <Star className="h-3 w-3" /> Shortlist
                      </span>
                    )}
                    {item.evaluationScore !== undefined && (
                      <span className="font-mono text-[10px] font-semibold bg-[#EFF4FE] text-[#1D4ED8] border border-[#2862E0]/20 px-2 py-0.5 rounded-[2px]">
                        Skor Evaluasi: {item.evaluationScore}/100
                      </span>
                    )}
                  </div>

                  <StatusBadge status={item.rawStatus || item.status} />
                </div>

                {/* Body */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                  <div className="xl:col-span-4 space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-[#2862E0] shrink-0" />
                      <h4 className="font-heading text-sm font-semibold text-[#0E1422] truncate">
                        {item.umkmOrg.name}
                      </h4>
                      {item.umkmOrg.isVerified && (
                        <ShieldCheck className="h-4 w-4 text-[#15803D] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[#5B6475]">
                      {item.umkmOrg.city}, {item.umkmOrg.province}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-semibold bg-[#EFF4FE] text-[#1E40AF] px-2 py-0.5 rounded-[2px]">
                        Readiness: {item.umkmOrg.readinessScore}/100
                      </span>
                      {item.compliancePercent !== undefined && (
                        <span className="font-mono text-[10px] font-semibold bg-[#F1F3F5] text-[#374151] px-2 py-0.5 rounded-[2px]">
                          Kesesuaian: {item.compliancePercent}%
                        </span>
                      )}
                      {item.sampleStatus && (
                        <span className="font-mono text-[10px] font-semibold bg-[#DCFCE7] text-[#166534] px-2 py-0.5 rounded-[2px]">
                          Sampel: {item.sampleStatus}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAFBFC] p-3.5 border border-[#E5E7EB] rounded-[4px] text-xs min-w-0">
                    <div className="space-y-0.5 min-w-0">
                      <span className="font-mono text-[10px] uppercase text-[#8B93A1] block">
                        Total Penawaran
                      </span>
                      <p className="font-heading text-base font-semibold tabular-nums text-[#0E1422] whitespace-nowrap">
                        Rp{item.totalPrice.toLocaleString("id-ID")}
                      </p>
                      <span className="font-mono text-[11px] text-[#5B6475] block">
                        Rp{item.unitPrice.toLocaleString("id-ID")}/pcs ·{" "}
                        {item.offeredQuantity} pcs
                      </span>
                    </div>

                    <div className="space-y-0.5 min-w-0">
                      <span className="font-mono text-[10px] uppercase text-[#8B93A1] block">
                        Lead Time Kerja
                      </span>
                      <p className="font-heading text-base font-semibold tabular-nums text-[#0E1422] whitespace-nowrap">
                        {item.leadTimeDays} Hari
                      </p>
                      <span
                        className={`font-mono text-[11px] block ${
                          isLeadTimeOverTarget
                            ? "text-[#B45309] font-medium"
                            : "text-[#15803D]"
                        }`}
                      >
                        Target: {item.rfqTargetLeadTime} Hari{" "}
                        {isLeadTimeOverTarget && "(Melewati target)"}
                      </span>
                    </div>
                  </div>

                  <div className="xl:col-span-3 flex flex-col sm:flex-row xl:flex-col flex-wrap gap-2 justify-end">
                    {item.orderId ? (
                      <Button
                        variant="default"
                        size="sm"
                        asChild
                        className="w-full h-9 text-xs font-semibold rounded-[4px] bg-[#15803D] hover:bg-[#166534] text-white"
                      >
                        <Link href={`/industri/order/${item.orderId}`}>
                          Lihat Rincian PO →
                        </Link>
                      </Button>
                    ) : (
                      <>
                        {item.status === "SUBMITTED" && (
                          <>
                            {item.allocationMode === "LOT" &&
                            item.lots?.some((l) => l.status === "WON") ? (
                              <Button
                                variant="default"
                                size="sm"
                                disabled={busyId === item.id}
                                onClick={() => handlePublishOrder(item)}
                                className="w-full sm:flex-1 xl:flex-none xl:w-full h-9 text-xs font-semibold rounded-[4px] whitespace-nowrap bg-[#15803D] hover:bg-[#166534]"
                              >
                                <Check className="h-3.5 w-3.5 mr-1 shrink-0" />
                                Terbitkan PO & Order
                              </Button>
                            ) : (
                              <Button
                                variant="default"
                                size="sm"
                                disabled={busyId === item.id}
                                onClick={() => handleAcceptQuotation(item)}
                                className="w-full sm:flex-1 xl:flex-none xl:w-full h-9 text-xs font-semibold rounded-[4px] whitespace-nowrap"
                              >
                                <Check className="h-3.5 w-3.5 mr-1 shrink-0" />
                                {item.allocationMode === "LOT"
                                  ? "Pilih Pemenang Lot"
                                  : "Terima & Terbitkan PO"}
                              </Button>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busyId === item.id}
                              onClick={() => handleToggleShortlist(item)}
                              className="w-full sm:flex-1 xl:flex-none xl:w-full h-9 text-xs rounded-[4px] whitespace-nowrap"
                            >
                              {item.shortlisted
                                ? "Hapus Shortlist"
                                : "Tambah ke Shortlist"}
                            </Button>
                            {!item.sampleStatus &&
                              item.allocationMode === "TUNGGAL" && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled={busyId === item.id}
                                  onClick={() =>
                                    handleRequestSample(item, null)
                                  }
                                  className="w-full sm:flex-1 xl:flex-none xl:w-full h-9 text-xs rounded-[4px] whitespace-nowrap"
                                >
                                  <FlaskConical className="h-3.5 w-3.5 mr-1 text-[#2862E0] shrink-0" />
                                  Minta Sampel
                                </Button>
                              )}
                            {!item.hasRevisionRoundUsed && (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={busyId === item.id}
                                onClick={() => setRevisionModalItem(item)}
                                className="w-full sm:flex-1 xl:flex-none xl:w-full h-9 text-xs rounded-[4px] whitespace-nowrap"
                              >
                                <RotateCcw className="h-3.5 w-3.5 mr-1 text-[#2862E0] shrink-0" />
                                Minta Revisi (1x)
                              </Button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => setRejectTarget(item)}
                              className="w-full text-center text-[11px] font-medium text-[#8B93A1] hover:text-[#B91C1C] transition-colors py-1"
                            >
                              Tolak Penawaran
                            </button>
                            <Link
                              href={`/industri/rfq/baru?visibility=UNDANGAN&from=${item.rfqNumber}`}
                              className="w-full block text-center text-[11px] font-medium text-[#2862E0] hover:underline py-0.5"
                            >
                              Buat RFQ Undangan (Negosiasi) →
                            </Link>
                          </>
                        )}

                        {item.allocationMode === "LOT" &&
                          !item.lots?.some((l) => l.status === "WON") &&
                          (openLotsByRfq[item.rfqId]?.length ?? 0) > 0 && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busyId === item.id}
                              onClick={() => {
                                const avail = openLotsByRfq[item.rfqId] ?? [];
                                setOfferLotTarget(item);
                                setOfferTargetLotId(avail[0]?.id ?? "");
                                setOfferNote("");
                              }}
                              className="w-full sm:flex-1 xl:flex-none xl:w-full h-9 text-xs font-semibold rounded-[4px] whitespace-nowrap border-[#2862E0]/30 text-[#2862E0] hover:bg-[#EFF4FE]"
                            >
                              <Send className="h-3.5 w-3.5 mr-1 shrink-0" />
                              Tawarkan ke Lot Terbuka
                            </Button>
                          )}

                        {item.status === "REVISION_REQUESTED" && (
                          <div className="w-full p-2.5 bg-[#FFFBEB] text-[#B45309] text-[11px] rounded-[4px] border border-[#FEF3C7] text-center">
                            Menunggu tanggapan revisi dari {item.umkmOrg.name}.
                          </div>
                        )}

                        {item.status === "ACCEPTED" && (
                          <Button
                            variant="default"
                            size="sm"
                            disabled={busyId === item.id}
                            onClick={() => handlePublishOrder(item)}
                            className="w-full h-9 text-xs font-semibold rounded-[4px] bg-[#15803D] hover:bg-[#166534]"
                          >
                            Terbitkan PO & Order
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {item.revisionNote && (
                  <div className="p-3 bg-[#FFFBEB] border-l-2 border-[#B45309] text-xs text-[#92400E] rounded-[2px]">
                    <span className="font-semibold block">
                      Catatan Revisi Terkirim:
                    </span>
                    <p className="mt-0.5">{item.revisionNote}</p>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="py-16 text-center text-xs sm:text-sm text-[#5B6475] space-y-2">
            <p className="text-[#0E1422] font-medium">
              Tidak ada penawaran pada kriteria filter ini.
            </p>
            <p className="text-xs text-[#8B93A1]">
              Coba sesuaikan tab status atau bersihkan pencarian Anda.
            </p>
          </div>
        )}
      </div>

      {/* Modal Minta Revisi */}
      {revisionModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#E5E7EB] rounded-[4px] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  Minta Klarifikasi / Revisi Penawaran
                </h3>
                <p className="text-xs text-[#5B6475]">
                  {revisionModalItem.umkmOrg.name} ·{" "}
                  {revisionModalItem.quotationNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevisionModalItem(null)}
                className="text-[#8B93A1] hover:text-[#0E1422] text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRequestRevision} className="space-y-4">
              <div className="p-3 bg-[#EFF4FE] text-[#1E40AF] text-xs rounded-[4px] leading-relaxed">
                Maksimal <strong>1 putaran revisi</strong> per penawaran dengan
                tenggat tanggapan 2×24 jam.
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#0E1422]">
                  Poin Klarifikasi / Catatan untuk UMKM *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={revisionNoteInput}
                  onChange={(e) => setRevisionNoteInput(e.target.value)}
                  placeholder="Contoh: Mohon tinjau kembali lead time menjadi 24 hari dan konfirmasi packing polybag satuan."
                  className="w-full rounded-[4px] border border-[#8B93A1] p-3 text-xs text-[#0E1422] focus:border-[#2862E0] focus:ring-1 focus:ring-[#2862E0] outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setRevisionModalItem(null)}
                  className="text-xs rounded-[4px]"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="default"
                  size="sm"
                  disabled={busyId === revisionModalItem.id}
                  className="text-xs font-semibold rounded-[4px]"
                >
                  {busyId === revisionModalItem.id
                    ? "Mengirim..."
                    : "Kirim Permintaan Revisi"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Tolak Penawaran */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-[4px] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#FEE2E2] text-[#B91C1C]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  Tolak Penawaran?
                </h3>
                <p className="text-xs text-[#5B6475] leading-relaxed">
                  Penawaran{" "}
                  <strong className="text-[#0E1422]">
                    {rejectTarget.quotationNumber}
                  </strong>{" "}
                  dari{" "}
                  <strong className="text-[#0E1422]">
                    {rejectTarget.umkmOrg.name}
                  </strong>{" "}
                  akan ditandai ditolak secara permanen.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRejectTarget(null)}
                className="rounded-[4px] text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busyId === rejectTarget.id}
                onClick={confirmRejectQuotation}
                className="rounded-[4px] bg-[#DC2626] text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                Ya, Tolak
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pilih Pemenang / Minta Sampel Mode LOT */}
      {lotAwardTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-[4px] p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  Pilih Lot untuk {lotAwardTarget.umkmOrg.name}
                </h3>
                <p className="text-xs text-[#5B6475]">
                  {lotAwardTarget.rfqNumber} · Mode LOT
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLotAwardTarget(null)}
                className="text-[#8B93A1] hover:text-[#0E1422]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {(lotAwardTarget.lots ?? []).map((lot) => (
                <label
                  key={lot.rfqLotId}
                  className={`flex items-center justify-between gap-2 p-3 rounded-[4px] border cursor-pointer ${
                    selectedLotId === lot.rfqLotId
                      ? "border-[#2862E0] bg-[#EFF4FE]"
                      : "border-[#E5E7EB]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="awardLot"
                      checked={selectedLotId === lot.rfqLotId}
                      onChange={() => setSelectedLotId(lot.rfqLotId)}
                      className="accent-[#2862E0]"
                    />
                    <div>
                      <span className="font-semibold text-[#0E1422]">
                        Lot {lot.lotName}
                      </span>
                      <span className="block text-[11px] text-[#5B6475]">
                        {lot.qtyTotal} pcs · Rp
                        {lot.unitPrice.toLocaleString("id-ID")}/pcs
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] font-semibold text-[#5B6475]">
                    {lot.sampleStatus
                      ? `Sampel: ${lot.sampleStatus}`
                      : lot.status}
                  </span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (selectedLotId) {
                    handleRequestSample(lotAwardTarget, selectedLotId);
                    setLotAwardTarget(null);
                  }
                }}
                className="rounded-[4px] text-xs"
              >
                <FlaskConical className="h-3.5 w-3.5 mr-1 text-[#2862E0]" />
                Minta Sampel Lot
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!selectedLotId || busyId === lotAwardTarget.id}
                onClick={() =>
                  handleAcceptQuotation(lotAwardTarget, selectedLotId)
                }
                className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
              >
                Tetapkan Pemenang Lot
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tawarkan ke Lot Terbuka (Rekomendasi UMKM yang Kalah Lot) */}
      {offerLotTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-[4px] p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  Tawarkan Lot Terbuka
                </h3>
                <p className="text-xs text-[#5B6475]">
                  Kirim rekomendasi ke {offerLotTarget.umkmOrg.name} (
                  {offerLotTarget.rfqNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfferLotTarget(null)}
                className="text-[#8B93A1] hover:text-[#0E1422]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#0E1422] mb-1.5">
                  Pilih Lot yang Masih Terbuka *
                </label>
                <div className="space-y-2">
                  {(openLotsByRfq[offerLotTarget.rfqId] ?? []).map((lot) => (
                    <label
                      key={lot.id}
                      className={`flex items-center justify-between gap-2 p-3 rounded-[4px] border cursor-pointer ${
                        offerTargetLotId === lot.id
                          ? "border-[#2862E0] bg-[#EFF4FE]"
                          : "border-[#E5E7EB]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="offerLot"
                          checked={offerTargetLotId === lot.id}
                          onChange={() => setOfferTargetLotId(lot.id)}
                          className="accent-[#2862E0]"
                        />
                        <span className="font-semibold text-[#0E1422]">
                          Lot {lot.name}
                        </span>
                      </span>
                      <span className="font-mono text-[#5B6475]">
                        {lot.qtyTotal} pcs
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={offerNote}
                  onChange={(e) => setOfferNote(e.target.value)}
                  placeholder="Mis. Lot A sudah terisi, kami menawarkan Anda mengambil Lot B dengan spesifikasi serupa."
                  className="w-full rounded-[4px] border border-[#8B93A1] p-2.5 text-xs text-[#0E1422]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOfferLotTarget(null)}
                className="rounded-[4px] text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!offerTargetLotId || busyId === offerLotTarget.id}
                onClick={async () => {
                  setBusyId(offerLotTarget.id);
                  setActionNotice(null);
                  const res = await offerOpenLotAction({
                    rfqId: offerLotTarget.rfqId,
                    targetLotId: offerTargetLotId,
                    umkmOrgId: offerLotTarget.umkmOrg.id,
                    note: offerNote.trim() || undefined,
                  });
                  setBusyId(null);
                  if (!res.success) {
                    setActionNotice({
                      kind: "error",
                      text: res.error ?? "Gagal mengirim tawaran lot.",
                    });
                    return;
                  }
                  setOfferLotTarget(null);
                  setActionNotice({
                    kind: "success",
                    text: `Tawaran Lot ${res.lotName} berhasil dikirim ke kotak masuk notifikasi ${res.umkmOrgName}.`,
                  });
                  window.dispatchEvent(new Event("rn-notif-refresh"));
                  router.refresh();
                }}
                className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
              >
                {busyId === offerLotTarget.id
                  ? "Mengirim..."
                  : "Kirim Tawaran Lot"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pecah Lot (Opsi 2 — Sub-Lot Independen) */}
      {splitTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-[4px] p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  Pecah Lot {splitTarget.name} ({splitTarget.qtyTotal} pcs)
                </h3>
                <p className="text-xs text-[#5B6475]">
                  {splitTarget.rfqNumber} · Dibagi jadi 2 sub-lot independen
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSplitTarget(null)}
                className="text-[#8B93A1] hover:text-[#0E1422]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#0E1422] mb-1">
                    Nama Sub-Lot 1 *
                  </label>
                  <input
                    type="text"
                    value={splitName1}
                    onChange={(e) => setSplitName1(e.target.value)}
                    className="w-full h-9 rounded-[4px] border border-[#8B93A1] px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0E1422] mb-1">
                    Nama Sub-Lot 2 *
                  </label>
                  <input
                    type="text"
                    value={splitName2}
                    onChange={(e) => setSplitName2(e.target.value)}
                    className="w-full h-9 rounded-[4px] border border-[#8B93A1] px-3 font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-[#0E1422]">
                    Proporsi Sub-Lot 1 : Sub-Lot 2
                  </label>
                  <span className="font-mono font-semibold text-[#2862E0]">
                    {splitShare}% : {100 - splitShare}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={90}
                  step={5}
                  value={splitShare}
                  onChange={(e) => setSplitShare(Number(e.target.value))}
                  className="w-full accent-[#2862E0]"
                />
                <p className="mt-1 text-[11px] text-[#5B6475]">
                  Estimasi: Lot {splitName1 || "1"} ≈{" "}
                  <strong className="font-mono">
                    {Math.floor((splitTarget.qtyTotal * splitShare) / 100)} pcs
                  </strong>{" "}
                  · Lot {splitName2 || "2"} ≈{" "}
                  <strong className="font-mono">
                    {splitTarget.qtyTotal -
                      Math.floor(
                        (splitTarget.qtyTotal * splitShare) / 100
                      )}{" "}
                    pcs
                  </strong>
                  . Masing-masing sub-lot tetap akan menjadi 1 PO &amp; escrow
                  terpisah.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSplitTarget(null)}
                className="rounded-[4px] text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={
                  !splitName1.trim() ||
                  !splitName2.trim() ||
                  busyId === splitTarget.id
                }
                onClick={async () => {
                  setBusyId(splitTarget.id);
                  setActionNotice(null);
                  const res = await splitLotAction({
                    rfqId: splitTarget.rfqId,
                    rfqLotId: splitTarget.id,
                    firstLotName: splitName1.trim(),
                    secondLotName: splitName2.trim(),
                    firstSharePercent: splitShare,
                  });
                  setBusyId(null);
                  if (!res.success) {
                    setActionNotice({
                      kind: "error",
                      text: res.error ?? "Gagal memecah lot.",
                    });
                    return;
                  }
                  setSplitTarget(null);
                  setActionNotice({
                    kind: "success",
                    text: `Lot ${splitTarget.name} berhasil dipecah menjadi Lot ${res.firstLotName} (${res.firstQty} pcs) dan Lot ${res.secondLotName} (${res.secondQty} pcs).`,
                  });
                  window.dispatchEvent(new Event("rn-notif-refresh"));
                  router.refresh();
                }}
                className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
              >
                {busyId === splitTarget.id ? "Memecah..." : "Ya, Pecah Lot"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
