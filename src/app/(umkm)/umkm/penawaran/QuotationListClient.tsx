"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Building2,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { PageHeader, SearchBar, StatusBadge, Button } from "@/components/ui";
import {
  confirmQuotationAddendumAction,
  withdrawQuotationAction,
} from "@/modules/quotations/actions";
import { SerializedQuotationItem } from "./page";

interface QuotationListClientProps {
  initialQuotations: SerializedQuotationItem[];
  organizationName: string;
}

export function QuotationListClient({
  initialQuotations,
  organizationName,
}: QuotationListClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    | "ALL"
    | "DRAFT"
    | "SUBMITTED"
    | "REVISION_REQUESTED"
    | "ACCEPTED"
    | "REJECTED"
  >("ALL");
  const [allocationFilter, setAllocationFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [withdrawTarget, setWithdrawTarget] =
    useState<SerializedQuotationItem | null>(null);

  const confirmWithdraw = async () => {
    if (!withdrawTarget) return;
    const targetId = withdrawTarget.id;
    setBusyId(targetId);
    setActionError(null);
    setActionSuccess(null);
    const res = await withdrawQuotationAction({ quotationId: targetId });
    setBusyId(null);
    setWithdrawTarget(null);
    if (!res.success) {
      setActionError(res.error || "Gagal menarik penawaran");
    } else {
      setActionSuccess("Penawaran berhasil ditarik.");
      router.refresh();
    }
  };

  const handleConfirmAddendum = async (quotationId: string) => {
    setBusyId(quotationId);
    setActionError(null);
    setActionSuccess(null);
    const res = await confirmQuotationAddendumAction({ quotationId });
    setBusyId(null);
    if (!res.success) {
      setActionError(res.error || "Gagal mengonfirmasi addendum");
    } else {
      setActionSuccess("Penawaran dikonfirmasi tetap berlaku pasca addendum.");
      router.refresh();
    }
  };

  // Metrik Instrumen Ringkasan
  const metrics = useMemo(() => {
    const total = initialQuotations.length;
    const draft = initialQuotations.filter((q) => q.status === "DRAFT").length;
    const submitted = initialQuotations.filter(
      (q) => q.status === "SUBMITTED"
    ).length;
    const revision = initialQuotations.filter(
      (q) =>
        q.status === "REVISION_REQUESTED" || q.status === "NEEDS_CONFIRMATION"
    ).length;
    const accepted = initialQuotations.filter(
      (q) => q.status === "ACCEPTED"
    ).length;
    const totalAcceptedValue = initialQuotations
      .filter((q) => q.status === "ACCEPTED")
      .reduce((sum, q) => sum + q.totalOfferedPrice, 0);

    return {
      total,
      draft,
      submitted,
      revision,
      accepted,
      totalAcceptedValue,
    };
  }, [initialQuotations]);

  // Filter Penawaran
  const filteredQuotations = useMemo(() => {
    return initialQuotations.filter((q) => {
      if (activeTab === "REVISION_REQUESTED") {
        if (
          q.status !== "REVISION_REQUESTED" &&
          q.status !== "NEEDS_CONFIRMATION"
        ) {
          return false;
        }
      } else if (activeTab === "REJECTED") {
        if (q.status !== "REJECTED" && q.status !== "WITHDRAWN") {
          return false;
        }
      } else if (activeTab !== "ALL" && q.status !== activeTab) {
        return false;
      }

      if (allocationFilter !== "ALL" && q.allocationMode !== allocationFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchQNum = q.quotationNumber.toLowerCase().includes(query);
        const matchRfqNum = q.rfqNumber.toLowerCase().includes(query);
        const matchTitle = q.rfqTitle.toLowerCase().includes(query);
        const matchIndustry = q.industryName.toLowerCase().includes(query);
        if (!matchQNum && !matchRfqNum && !matchTitle && !matchIndustry) {
          return false;
        }
      }

      return true;
    });
  }, [initialQuotations, activeTab, allocationFilter, searchQuery]);

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="w-full space-y-0 divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      {/* 1. Header Kompartemen */}
      <div className="p-6">
        <PageHeader
          className="border-b-0 pb-0"
          category="Manajemen Tender & Komitmen"
          title="Penawaran Saya"
          description={`Kelola status tender yang telah Anda ajukan atas nama ${organizationName}. Pantau proses evaluasi pembeli dan kelola tanggapan revisi resmi.`}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="default" size="sm" asChild>
                <Link
                  href="/umkm/rfq"
                  className="flex items-center gap-1.5 text-xs font-semibold rounded-[4px]"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  Cari Tender Baru
                </Link>
              </Button>
            </div>
          }
        />

        {/* In-Page Search Bar */}
        <div className="mt-5">
          <SearchBar
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery("")}
            placeholder="Cari berdasarkan nomor penawaran (Q-xxxx), nomor RFQ (RFQ-0007), atau mitra industri..."
          />
        </div>

        {actionError && (
          <div className="mt-4 rounded-[4px] border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs font-medium text-[#B91C1C]">
            {actionError}
          </div>
        )}
        {actionSuccess && (
          <div className="mt-4 rounded-[4px] border border-[#15803D]/30 bg-[#DCFCE7] p-3 text-xs font-medium text-[#166534]">
            {actionSuccess}
          </div>
        )}
      </div>

      {/* 2. Stat Strip 4-Kolom */}
      <div className="grid grid-cols-2 divide-y divide-[#E5E7EB] bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
        <div className="p-5 bg-white transition-colors hover:bg-[#FAFBFC]">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475] flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-[#2862E0]" /> Total Penawaran
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {metrics.total}
          </p>
          <span className="font-mono text-[11px] text-[#5B6475]">
            {metrics.draft > 0
              ? `${metrics.draft} draft`
              : "Penawaran diajukan"}
          </span>
        </div>

        <div className="p-5 bg-white transition-colors hover:bg-[#FAFBFC]">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475] flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-[#B45309]" /> Sedang Evaluasi
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {metrics.submitted}
          </p>
          <span className="font-mono text-[11px] text-[#5B6475]">
            Menunggu review pembeli
          </span>
        </div>

        <div className="p-5 bg-white transition-colors hover:bg-[#FAFBFC]">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475] flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 text-[#DC2626]" /> Butuh Tindak
            Lanjut
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {metrics.revision}
          </p>
          <span className="font-mono text-[11px] text-[#5B6475]">
            Revisi / Konfirmasi Addendum
          </span>
        </div>

        <div className="p-5 bg-white transition-colors hover:bg-[#FAFBFC]">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6475] flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" /> Menang /
            Diterima
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-[#0E1422]">
            {metrics.accepted}
          </p>
          <span className="font-mono text-[11px] text-[#15803D] font-medium">
            {formatRupiah(metrics.totalAcceptedValue)}
          </span>
        </div>
      </div>

      {/* 3. Underline Tabs */}
      <div className="px-6 border-b border-[#E5E7EB] bg-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6 text-xs sm:text-sm font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("ALL")}
            className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "ALL"
                ? "border-[#2862E0] text-[#0E1422] font-semibold"
                : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
            }`}
          >
            Semua
            <span className="bg-[#EFF4FE] text-[#2862E0] font-mono text-[10px] px-1.5 py-0.2 rounded-[2px] font-semibold">
              {metrics.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("DRAFT")}
            className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "DRAFT"
                ? "border-[#2862E0] text-[#0E1422] font-semibold"
                : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
            }`}
          >
            Draft
            <span className="bg-[#F1F3F5] text-[#374151] font-mono text-[10px] px-1.5 py-0.2 rounded-[2px] font-semibold">
              {metrics.draft}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("SUBMITTED")}
            className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "SUBMITTED"
                ? "border-[#2862E0] text-[#0E1422] font-semibold"
                : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
            }`}
          >
            Sedang Dievaluasi
            <span className="bg-[#EFF4FE] text-[#2862E0] font-mono text-[10px] px-1.5 py-0.2 rounded-[2px] font-semibold">
              {metrics.submitted}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("REVISION_REQUESTED")}
            className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "REVISION_REQUESTED"
                ? "border-[#2862E0] text-[#0E1422] font-semibold"
                : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
            }`}
          >
            Revisi / Addendum
            {metrics.revision > 0 && (
              <span className="bg-[#FEE2E2] text-[#DC2626] font-mono text-[10px] px-1.5 py-0.2 rounded-[2px] font-bold">
                {metrics.revision}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ACCEPTED")}
            className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "ACCEPTED"
                ? "border-[#2862E0] text-[#0E1422] font-semibold"
                : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
            }`}
          >
            Diterima
            <span className="bg-[#DCFCE7] text-[#15803D] font-mono text-[10px] px-1.5 py-0.2 rounded-[2px] font-semibold">
              {metrics.accepted}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("REJECTED")}
            className={`py-3.5 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === "REJECTED"
                ? "border-[#2862E0] text-[#0E1422] font-semibold"
                : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
            }`}
          >
            Tidak Terpilih / Ditarik
          </button>
        </div>

        <div className="flex items-center gap-2 py-2">
          <span className="font-mono text-[11px] text-[#5B6475] shrink-0">
            Mode Alokasi:
          </span>
          <select
            value={allocationFilter}
            onChange={(e) => setAllocationFilter(e.target.value)}
            className="rounded-[4px] border border-[#8B93A1] bg-white px-2 py-1 text-xs text-[#0E1422] focus:border-[#2862E0] focus:outline-none"
          >
            <option value="ALL">Semua Mode</option>
            <option value="TUNGGAL">Pemenang Tunggal</option>
            <option value="LOT">Split Award (Per Lot)</option>
          </select>
        </div>
      </div>

      {/* 4. Daftar Penawaran */}
      {filteredQuotations.length > 0 ? (
        <div className="divide-y divide-[#E5E7EB]">
          {filteredQuotations.map((quotation) => {
            const canWithdraw = [
              "DRAFT",
              "SUBMITTED",
              "NEEDS_CONFIRMATION",
              "SHORTLISTED",
              "REVISION_REQUESTED",
              "RESUBMITTED",
            ].includes(quotation.rawStatus);

            return (
              <div
                key={quotation.id}
                className="px-6 py-5 space-y-3.5 transition-colors hover:bg-[#FAFBFC]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#2862E0] bg-[#EFF4FE] px-2 py-0.5 rounded-[2px]">
                      {quotation.quotationNumber}
                    </span>
                    <span className="font-mono text-[10px] text-[#5B6475] bg-[#F1F3F5] px-1.5 py-0.5 rounded-[2px]">
                      v{quotation.version}
                    </span>
                    <span className="text-xs text-[#5B6475]">untuk</span>
                    <Link
                      href={`/umkm/rfq/${quotation.rfqNumber}`}
                      className="font-mono text-xs font-semibold text-[#0E1422] hover:text-[#2862E0] transition-colors"
                    >
                      {quotation.rfqNumber}
                    </Link>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#5B6475]">
                      Kesesuaian: {quotation.compliancePercent}%
                    </span>
                    <span className="font-mono text-[11px] text-[#5B6475]">
                      · {formatDate(quotation.submittedAt)}
                    </span>
                    {quotation.status === "DRAFT" && (
                      <StatusBadge status="PENDING">Draft</StatusBadge>
                    )}
                    {quotation.status === "SUBMITTED" && (
                      <StatusBadge status="PENDING">
                        Sedang Dievaluasi
                      </StatusBadge>
                    )}
                    {quotation.status === "NEEDS_CONFIRMATION" && (
                      <StatusBadge status="WARNING">
                        Perlu Konfirmasi Addendum
                      </StatusBadge>
                    )}
                    {quotation.status === "REVISION_REQUESTED" && (
                      <StatusBadge status="WARNING">
                        Permintaan Revisi
                      </StatusBadge>
                    )}
                    {quotation.status === "ACCEPTED" && (
                      <StatusBadge status="SUCCESS">
                        Penawaran Diterima
                      </StatusBadge>
                    )}
                    {quotation.status === "REJECTED" && (
                      <StatusBadge status="REJECTED">
                        Tidak Terpilih
                      </StatusBadge>
                    )}
                    {quotation.status === "WITHDRAWN" && (
                      <StatusBadge status="REJECTED">Ditarik</StatusBadge>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                      {quotation.rfqTitle}
                    </h3>
                    {quotation.lotSummary && (
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8] bg-[#EFF4FE] border border-[#2862E0]/25 px-2.5 py-0.5 rounded-[2px] shrink-0">
                        {quotation.lotSummary}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6475]">
                    <span className="flex items-center gap-1 font-medium text-[#0E1422]">
                      <Building2 className="h-3.5 w-3.5 text-[#5B6475]" />
                      {quotation.industryName} ({quotation.industryCity})
                    </span>
                    <span>·</span>
                    <span className="font-mono bg-[#F1F3F5] text-[#374151] px-2 py-0.5 rounded-[2px] text-[11px]">
                      Mode {quotation.allocationMode}
                    </span>
                  </div>
                </div>

                {quotation.status === "REVISION_REQUESTED" &&
                  quotation.revisionNote && (
                    <div className="rounded-[4px] border border-[#DC2626]/30 bg-[#FEF2F2] p-3.5 text-xs space-y-1">
                      <span className="font-semibold text-[#B91C1C] flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        Catatan Revisi dari Pembeli (maksimal 1 putaran):
                      </span>
                      <p className="text-[#7F1D1D] leading-relaxed">
                        {quotation.revisionNote}
                      </p>
                    </div>
                  )}

                {quotation.status === "NEEDS_CONFIRMATION" && (
                  <div className="rounded-[4px] border border-[#D97706]/30 bg-[#FEF3C7] p-3.5 text-xs text-[#92400E] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Addendum RFQ baru telah diterbitkan (Q-07). Silakan
                      konfirmasi penawaran tetap berlaku atau kirim revisi.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        busyId === quotation.id || quotation.isDeadlinePassed
                      }
                      onClick={() => handleConfirmAddendum(quotation.id)}
                      className="rounded-[4px] text-xs font-semibold bg-[#B45309] text-white hover:bg-[#92400E]"
                    >
                      Konfirmasi Tetap Berlaku
                    </Button>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAFBFC] p-3.5 rounded-[4px] border border-[#E5E7EB] text-xs">
                  <div>
                    <span className="text-[#5B6475] block">
                      Total Nilai Penawaran:
                    </span>
                    <span className="font-mono font-bold text-sm text-[#0E1422]">
                      {formatRupiah(quotation.totalOfferedPrice)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#5B6475] block">
                      Harga Satuan Rata-rata:
                    </span>
                    <span className="font-mono font-semibold text-[#0E1422]">
                      {formatRupiah(quotation.unitPrice)} / pcs
                    </span>
                  </div>
                  <div>
                    <span className="text-[#5B6475] block">
                      Total Kuantitas:
                    </span>
                    <span className="font-mono font-semibold text-[#0E1422]">
                      {quotation.totalQuantity.toLocaleString("id-ID")} pcs
                    </span>
                  </div>
                  <div>
                    <span className="text-[#5B6475] block">Lead Time:</span>
                    <span className="font-mono font-semibold text-[#0E1422]">
                      {quotation.leadTimeDays} hari
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="font-mono text-[11px] text-[#5B6475]">
                    Berlaku sampai: {formatDate(quotation.validUntil)}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" asChild>
                      <Link
                        href={`/umkm/rfq/${quotation.rfqNumber}`}
                        className="rounded-[4px] text-xs font-semibold"
                      >
                        Rincian RFQ
                      </Link>
                    </Button>

                    {canWithdraw && !quotation.isDeadlinePassed && (
                      <Button variant="default" size="sm" asChild>
                        <Link
                          href={`/umkm/rfq/${quotation.rfqNumber}/penawaran`}
                          className="rounded-[4px] text-xs font-semibold bg-[#2862E0]"
                        >
                          {quotation.status === "DRAFT"
                            ? "Lanjutkan Draft"
                            : "Edit / Kirim Revisi"}
                          <ArrowRight className="h-3.5 w-3.5 ml-1" />
                        </Link>
                      </Button>
                    )}

                    {canWithdraw && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busyId === quotation.id}
                        onClick={() => setWithdrawTarget(quotation)}
                        className="rounded-[4px] text-xs font-semibold text-[#B91C1C] border-[#DC2626]/30 hover:bg-[#FEF2F2]"
                      >
                        {busyId === quotation.id ? "Memproses..." : "Tarik"}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-12 text-center space-y-3">
          <Briefcase className="h-8 w-8 text-[#8B93A1] mx-auto" />
          <h3 className="font-heading text-base font-semibold text-[#0E1422]">
            Tidak Ada Penawaran pada Kategori Ini
          </h3>
          <p className="text-xs text-[#5B6475] max-w-sm mx-auto leading-relaxed">
            Belum ada penawaran tender yang cocok dengan tab status atau kata
            kunci pencarian yang Anda pilih.
          </p>
          <div className="pt-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setActiveTab("ALL");
                setAllocationFilter("ALL");
                setSearchQuery("");
              }}
              className="rounded-[4px] text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Reset Filter Status
            </Button>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Tarik Penawaran (custom, menggantikan confirm browser) */}
      {withdrawTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#FEE2E2] text-[#B91C1C]">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  Tarik Penawaran?
                </h3>
                <p className="text-xs text-[#5B6475] leading-relaxed">
                  Apakah Anda yakin ingin menarik penawaran{" "}
                  <strong className="text-[#0E1422]">
                    {withdrawTarget.quotationNumber}
                  </strong>{" "}
                  untuk RFQ{" "}
                  <strong className="text-[#0E1422]">
                    {withdrawTarget.rfqNumber}
                  </strong>
                  ? Penawaran yang ditarik tidak akan ikut dievaluasi pembeli.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busyId === withdrawTarget.id}
                onClick={() => setWithdrawTarget(null)}
                className="rounded-[4px] text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busyId === withdrawTarget.id}
                onClick={confirmWithdraw}
                className="rounded-[4px] bg-[#DC2626] text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                {busyId === withdrawTarget.id
                  ? "Menarik..."
                  : "Ya, Tarik Penawaran"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
