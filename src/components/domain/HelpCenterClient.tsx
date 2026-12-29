"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Bug,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Plus,
  Pencil,
  Trash2,
  X,
  ArrowRight,
  Send,
} from "lucide-react";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import {
  deleteHelpEntryAction,
  saveHelpEntryAction,
  submitBugReportAction,
  updateBugReportAction,
} from "@/modules/help/actions";
import type { BugReportDto, HelpEntryDto } from "@/modules/help/repo";
import type { WhatIfItem } from "@/modules/help/default-entries";

interface HelpCenterClientProps {
  viewerRole: "UMKM" | "INDUSTRY" | "ADMIN";
  initialEntries: HelpEntryDto[];
  initialTickets: BugReportDto[];
}

const SEVERITY_STYLES: Record<string, string> = {
  LOW: "bg-[#F1F3F5] text-[#374151]",
  MEDIUM: "bg-[#EFF4FE] text-[#1D4ED8]",
  HIGH: "bg-[#FEF3C7] text-[#92400E]",
  CRITICAL: "bg-[#FEE2E2] text-[#B91C1C]",
};

const STATUS_STYLES: Record<string, string> = {
  OPEN: "bg-[#FEF3C7] text-[#92400E]",
  IN_PROGRESS: "bg-[#EFF4FE] text-[#1D4ED8]",
  RESOLVED: "bg-[#DCFCE7] text-[#15803D]",
  CLOSED: "bg-[#F1F3F5] text-[#374151]",
};

const EMPTY_WHAT_IF: WhatIfItem = { condition: "", cause: "", steps: [""] };

export function HelpCenterClient({
  viewerRole,
  initialEntries,
  initialTickets,
}: HelpCenterClientProps) {
  const isAdmin = viewerRole === "ADMIN";

  const [entries, setEntries] = useState<HelpEntryDto[]>(initialEntries);
  const [tickets, setTickets] = useState<BugReportDto[]>(initialTickets);
  const [activeTab, setActiveTab] = useState<"FAQ" | "TICKETS">("FAQ");
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(
    initialEntries[0]?.id ?? null
  );
  const [tracedEntry, setTracedEntry] = useState<HelpEntryDto | null>(null);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  // Admin FAQ Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [fRuleCode, setFRuleCode] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fCategory, setFCategory] = useState("Verifikasi & Akun");
  const [fRoleScope, setFRoleScope] = useState<"UMKM" | "INDUSTRY" | "BOTH">(
    "BOTH"
  );
  const [fSummary, setFSummary] = useState("");
  const [fRuleDetail, setFRuleDetail] = useState("");
  const [fStepsText, setFStepsText] = useState("");
  const [fExpected, setFExpected] = useState("");
  const [fWhatIfs, setFWhatIfs] = useState<WhatIfItem[]>([]);
  const [fRelatedText, setFRelatedText] = useState("");
  const [fRouteHref, setFRouteHref] = useState("");
  const [fSortOrder, setFSortOrder] = useState("100");
  const [savingEntry, setSavingEntry] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HelpEntryDto | null>(null);

  // Bug Ticket Form state (UMKM / INDUSTRY)
  const [bTitle, setBTitle] = useState("");
  const [bFeature, setBFeature] = useState("");
  const [bPageUrl, setBPageUrl] = useState("");
  const [bRuleCode, setBRuleCode] = useState("");
  const [bSeverity, setBSeverity] = useState<
    "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  >("MEDIUM");
  const [bSteps, setBSteps] = useState("");
  const [bExpected, setBExpected] = useState("");
  const [bActual, setBActual] = useState("");
  const [submittingBug, setSubmittingBug] = useState(false);

  // Admin ticket filter & editing state
  const [ticketStatusFilter, setTicketStatusFilter] = useState("ALL");
  const [ticketDraftNotes, setTicketDraftNotes] = useState<
    Record<string, string>
  >({});
  const [ticketDraftStatus, setTicketDraftStatus] = useState<
    Record<string, "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED">
  >({});
  const [savingTicketId, setSavingTicketId] = useState<string | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(entries.map((e) => e.category))),
    [entries]
  );

  const entryByCode = useMemo(() => {
    const map = new Map<string, HelpEntryDto>();
    for (const e of entries) map.set(e.ruleCode.toUpperCase(), e);
    return map;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (selectedCategory !== "ALL" && e.category !== selectedCategory)
        return false;
      if (!q) return true;
      return (
        e.ruleCode.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.ruleDetail.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.steps.some((s) => s.toLowerCase().includes(q)) ||
        e.expectedResult.toLowerCase().includes(q) ||
        e.whatIfs.some(
          (w) =>
            w.condition.toLowerCase().includes(q) ||
            w.cause.toLowerCase().includes(q) ||
            w.steps.some((st) => st.toLowerCase().includes(q))
        )
      );
    });
  }, [entries, query, selectedCategory]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) =>
      ticketStatusFilter === "ALL" ? true : t.status === ticketStatusFilter
    );
  }, [tickets, ticketStatusFilter]);

  const openCount = useMemo(
    () => tickets.filter((t) => t.status === "OPEN").length,
    [tickets]
  );

  const openCreateEditor = () => {
    setEditId(undefined);
    setFRuleCode("");
    setFTitle("");
    setFCategory(categories[0] ?? "Verifikasi & Akun");
    setFRoleScope("BOTH");
    setFSummary("");
    setFRuleDetail("");
    setFStepsText("");
    setFExpected("");
    setFWhatIfs([{ ...EMPTY_WHAT_IF }]);
    setFRelatedText("");
    setFRouteHref("");
    setFSortOrder(String((entries.length + 1) * 10));
    setEditorOpen(true);
  };

  const openEditEditor = (entry: HelpEntryDto) => {
    setEditId(entry.id);
    setFRuleCode(entry.ruleCode);
    setFTitle(entry.title);
    setFCategory(entry.category);
    setFRoleScope(entry.roleScope);
    setFSummary(entry.summary);
    setFRuleDetail(entry.ruleDetail);
    setFStepsText(entry.steps.join("\n"));
    setFExpected(entry.expectedResult);
    setFWhatIfs(
      entry.whatIfs.length > 0
        ? entry.whatIfs.map((w) => ({ ...w, steps: [...w.steps] }))
        : []
    );
    setFRelatedText(entry.relatedCodes.join(", "));
    setFRouteHref(entry.routeHref ?? "");
    setFSortOrder(String(entry.sortOrder));
    setEditorOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEntry(true);
    setNotice(null);
    const cleanedWhatIfs = fWhatIfs
      .map((w) => ({
        condition: w.condition.trim(),
        cause: w.cause.trim(),
        steps: w.steps.map((s) => s.trim()).filter(Boolean),
      }))
      .filter((w) => w.condition && w.cause && w.steps.length > 0);

    const res = await saveHelpEntryAction({
      id: editId,
      ruleCode: fRuleCode,
      title: fTitle,
      category: fCategory,
      roleScope: fRoleScope,
      summary: fSummary,
      ruleDetail: fRuleDetail,
      steps: fStepsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      expectedResult: fExpected,
      whatIfs: cleanedWhatIfs,
      relatedCodes: fRelatedText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      routeHref: fRouteHref,
      sortOrder: Number(fSortOrder) || 100,
    });
    setSavingEntry(false);

    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }

    setEntries((prev) => {
      const next = editId
        ? prev.map((it) => (it.id === editId ? res.entry : it))
        : [...prev, res.entry];
      return next.sort(
        (a, b) =>
          a.sortOrder - b.sortOrder || a.ruleCode.localeCompare(b.ruleCode)
      );
    });
    setEditorOpen(false);
    setExpandedId(res.entry.id);
    setNotice({
      kind: "success",
      text: `Panduan ${res.entry.ruleCode} berhasil disimpan dan langsung berlaku untuk pengguna.`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await deleteHelpEntryAction(deleteTarget.id);
    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      setDeleteTarget(null);
      return;
    }
    setEntries((prev) => prev.filter((it) => it.id !== deleteTarget.id));
    setNotice({
      kind: "success",
      text: `Panduan ${deleteTarget.ruleCode} berhasil dihapus.`,
    });
    setDeleteTarget(null);
  };

  const handleSubmitBug = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingBug(true);
    setNotice(null);
    const res = await submitBugReportAction({
      title: bTitle,
      feature: bFeature,
      pageUrl: bPageUrl,
      relatedRuleCode: bRuleCode,
      severity: bSeverity,
      stepsToReproduce: bSteps,
      expectedBehavior: bExpected,
      actualBehavior: bActual,
    });
    setSubmittingBug(false);

    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }

    setTickets((prev) => [res.report, ...prev]);
    setBTitle("");
    setBFeature("");
    setBPageUrl("");
    setBRuleCode("");
    setBSeverity("MEDIUM");
    setBSteps("");
    setBExpected("");
    setBActual("");
    setNotice({
      kind: "success",
      text: `Tiket laporan bug ${res.report.ticketNumber} berhasil dikirim dan akan ditinjau Admin.`,
    });
    window.dispatchEvent(new Event("rn-notif-refresh"));
  };

  const handleUpdateTicket = async (ticket: BugReportDto) => {
    setSavingTicketId(ticket.id);
    setNotice(null);
    const status = ticketDraftStatus[ticket.id] ?? ticket.status;
    const adminNote = ticketDraftNotes[ticket.id] ?? ticket.adminNote ?? "";
    const res = await updateBugReportAction({
      id: ticket.id,
      status,
      adminNote,
    });
    setSavingTicketId(null);

    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }

    setTickets((prev) =>
      prev.map((t) => (t.id === ticket.id ? res.report : t))
    );
    setNotice({
      kind: "success",
      text: `Tiket ${res.report.ticketNumber} diperbarui menjadi ${res.report.status}.`,
    });
    window.dispatchEvent(new Event("rn-notif-refresh"));
  };

  const handleTraceRule = (code: string) => {
    const found = entryByCode.get(code.toUpperCase());
    if (found) {
      setTracedEntry(found);
    } else {
      setActiveTab("FAQ");
      setSelectedCategory("ALL");
      setQuery(code);
    }
  };

  const jumpToBugWithRule = (entry: HelpEntryDto) => {
    setBRuleCode(entry.ruleCode);
    setBFeature(`${entry.category} — ${entry.title}`);
    setBPageUrl(entry.routeHref ?? "");
    setActiveTab("TICKETS");
    setTracedEntry(null);
  };

  return (
    <div className="bg-white border border-[#E5E7EB] divide-y divide-[#E5E7EB]">
      <div className="p-6 sm:p-8 bg-white">
        <PageHeader
          className="border-b-0 pb-0"
          category={
            isAdmin
              ? "Kelola Pusat Bantuan & Bug Tracker"
              : viewerRole === "UMKM"
                ? "Pusat Bantuan Mitra UMKM"
                : "Pusat Bantuan Pembeli Industri"
          }
          title={
            isAdmin
              ? "Manajemen FAQ, Aturan & Tiket Bug"
              : "FAQ, Aturan Sistem & Panduan Penggunaan"
          }
          description={
            isAdmin
              ? "Edit seluruh panduan tata cara, rincian aturan bisnis, skenario What-If, dan tangani tiket laporan bug dari UMKM maupun Industri."
              : "Pelajari tata cara setiap fitur sesuai tombol sebenarnya, hasil yang diharapkan, penanganan kondisi What-If, atau kirim tiket laporan bug ke Admin."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && activeTab === "FAQ" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={openCreateEditor}
                  className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white hover:bg-[#2858B8]"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Tambah Aturan / FAQ
                </Button>
              )}
              <StatusBadge
                variant="info"
                className="font-mono text-xs px-2.5 py-1 rounded-[2px] whitespace-nowrap"
              >
                {entries.length} Aturan & Panduan
              </StatusBadge>
            </div>
          }
        />
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between px-6 py-3 text-xs ${
            notice.kind === "success"
              ? "bg-[#F0FDF4] text-[#15803D]"
              : "bg-[#FEF2F2] text-[#B91C1C]"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 hover:opacity-75"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Underline Tabs */}
      <div className="flex items-center gap-6 px-6 bg-white">
        <button
          type="button"
          onClick={() => setActiveTab("FAQ")}
          className={`inline-flex items-center gap-2 py-3.5 border-b-2 text-xs font-medium transition-colors ${
            activeTab === "FAQ"
              ? "border-[#2862E0] text-[#0E1422] font-semibold"
              : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Panduan, Aturan & What-If ({entries.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("TICKETS")}
          className={`inline-flex items-center gap-2 py-3.5 border-b-2 text-xs font-medium transition-colors ${
            activeTab === "TICKETS"
              ? "border-[#2862E0] text-[#0E1422] font-semibold"
              : "border-transparent text-[#5B6475] hover:text-[#0E1422]"
          }`}
        >
          <Bug className="h-4 w-4" />
          {isAdmin
            ? `Tiket Laporan Bug (${tickets.length})`
            : `Lapor Bug / Tiket Saya (${tickets.length})`}
          {isAdmin && openCount > 0 && (
            <span className="rounded-[2px] bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#92400E]">
              {openCount} baru
            </span>
          )}
        </button>
      </div>

      {/* ================= TAB 1: FAQ, RULES & WHAT-IF ================= */}
      {activeTab === "FAQ" && (
        <div className="divide-y divide-[#E5E7EB]">
          {/* Search + Category Filter */}
          <div className="px-6 py-4 bg-[#FAFBFC] space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B93A1]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kode aturan (mis. 7.4.3, BR-01, R-04), tombol, error, atau skenario What-If..."
                className="w-full h-10 rounded-[4px] border border-[#E5E7EB] bg-white pl-9 pr-3 text-xs text-[#0E1422] focus:border-[#2862E0] focus:outline-none focus:ring-1 focus:ring-[#2862E0]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={`rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selectedCategory === "ALL"
                    ? "border-[#2862E0] bg-[#EFF4FE] text-[#2862E0]"
                    : "border-[#E5E7EB] bg-white text-[#5B6475] hover:text-[#0E1422]"
                }`}
              >
                Semua ({entries.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    selectedCategory === cat
                      ? "border-[#2862E0] bg-[#EFF4FE] text-[#2862E0]"
                      : "border-[#E5E7EB] bg-white text-[#5B6475] hover:text-[#0E1422]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Entries List */}
          <div className="divide-y divide-[#E5E7EB]">
            {filteredEntries.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-[#5B6475]">
                Tidak ada aturan atau panduan yang cocok dengan pencarian Anda.
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isOpen = expandedId === entry.id;
                return (
                  <article key={entry.id} className="bg-white">
                    <div
                      onClick={() => setExpandedId(isOpen ? null : entry.id)}
                      className="flex items-start justify-between gap-4 px-6 py-4 cursor-pointer hover:bg-[#FAFBFC] transition-colors"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-[2px] bg-[#EFF4FE] px-2 py-0.5 font-mono text-[11px] font-bold text-[#2862E0]">
                            {entry.ruleCode}
                          </span>
                          <span className="rounded-[2px] bg-[#F1F3F5] px-2 py-0.5 font-mono text-[10px] font-medium text-[#374151]">
                            {entry.category}
                          </span>
                          <span className="rounded-[2px] bg-[#FAFBFC] border border-[#E5E7EB] px-1.5 py-0.5 font-mono text-[10px] text-[#5B6475]">
                            {entry.roleScope === "BOTH"
                              ? "UMKM & Industri"
                              : entry.roleScope}
                          </span>
                        </div>
                        <h3 className="font-heading text-sm sm:text-base font-semibold text-[#0E1422]">
                          {entry.title}
                        </h3>
                        <p className="text-xs text-[#5B6475] leading-relaxed">
                          {entry.summary}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pt-1">
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              title="Edit aturan"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditEditor(entry);
                              }}
                              className="p-1.5 rounded-[4px] border border-[#E5E7EB] text-[#5B6475] hover:bg-[#EFF4FE] hover:text-[#2862E0]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Hapus aturan"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(entry);
                              }}
                              className="p-1.5 rounded-[4px] border border-[#E5E7EB] text-[#5B6475] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <span className="p-1 text-[#8B93A1]">
                          {isOpen ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </span>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-[#E5E7EB] bg-[#FAFBFC] px-6 py-5 space-y-5 text-xs">
                        {/* Detail Aturan */}
                        <div className="rounded-[4px] border border-[#E5E7EB] bg-white p-4 space-y-1.5">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#2862E0] block">
                            Rincian Aturan ({entry.ruleCode})
                          </span>
                          <p className="text-[#0E1422] leading-relaxed">
                            {entry.ruleDetail}
                          </p>
                        </div>

                        {/* Tata Cara Penggunaan */}
                        <div className="space-y-2">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0E1422] block">
                            Tata Cara Penggunaan (Step-by-Step)
                          </span>
                          <ol className="space-y-1.5 rounded-[4px] border border-[#E5E7EB] bg-white p-4 list-decimal list-inside text-[#0E1422]">
                            {entry.steps.map((step, idx) => (
                              <li key={idx} className="leading-relaxed">
                                {step}
                              </li>
                            ))}
                          </ol>
                        </div>

                        {/* Expected Result */}
                        <div className="rounded-[4px] border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-1">
                          <div className="flex items-center gap-1.5 text-[#15803D] font-semibold">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>Hasil yang Diharapkan (Expected Result)</span>
                          </div>
                          <p className="text-[#166534] leading-relaxed">
                            {entry.expectedResult}
                          </p>
                        </div>

                        {/* What If Section */}
                        {entry.whatIfs.length > 0 && (
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#92400E]">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>
                                What If? (Jika Tidak Sesuai Expected Result)
                              </span>
                            </div>
                            <div className="space-y-2.5">
                              {entry.whatIfs.map((wif, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-[4px] border border-[#FDE68A] bg-[#FFFBEB] p-4 space-y-2"
                                >
                                  <p className="font-semibold text-[#92400E]">
                                    Kondisi: {wif.condition}
                                  </p>
                                  <p className="text-[#B45309]">
                                    <strong>Penyebab:</strong> {wif.cause}
                                  </p>
                                  <div className="space-y-1 pt-0.5">
                                    <span className="font-semibold text-[#92400E] block">
                                      Langkah Penanganan:
                                    </span>
                                    <ol className="list-decimal list-inside space-y-1 text-[#78350F]">
                                      {wif.steps.map((s, sIdx) => (
                                        <li key={sIdx}>{s}</li>
                                      ))}
                                    </ol>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Related Rule Chips + Footer Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-[#5B6475]">
                              Aturan terkait:
                            </span>
                            {entry.relatedCodes.length > 0 ? (
                              entry.relatedCodes.map((code) => (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={() => handleTraceRule(code)}
                                  className="rounded-[2px] border border-[#BFDBFE] bg-[#EFF4FE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
                                >
                                  {code} →
                                </button>
                              ))
                            ) : (
                              <span className="text-[11px] text-[#8B93A1]">
                                -
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {!isAdmin && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => jumpToBugWithRule(entry)}
                                className="rounded-[4px] text-xs"
                              >
                                <Bug className="h-3.5 w-3.5 mr-1 text-[#B91C1C]" />
                                Laporkan Kendala Aturan Ini
                              </Button>
                            )}
                            {entry.routeHref && (
                              <Button
                                type="button"
                                size="sm"
                                asChild
                                className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white hover:bg-[#2858B8]"
                              >
                                <Link href={entry.routeHref}>
                                  Buka Menu Terkait
                                  <ExternalLink className="h-3.5 w-3.5 ml-1" />
                                </Link>
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: BUG REPORT TICKETS ================= */}
      {activeTab === "TICKETS" && (
        <div className="p-6 space-y-6">
          {/* Submission Form for UMKM / INDUSTRY */}
          {!isAdmin && (
            <section className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-5 space-y-4">
              <div className="border-b border-[#E5E7EB] pb-3">
                <h2 className="font-heading text-base font-semibold text-[#0E1422]">
                  Formulir Tiket Laporan Bug / Kendala
                </h2>
                <p className="text-xs text-[#5B6475] mt-0.5">
                  Menemukan hasil yang tidak sesuai Expected Result atau bug di
                  website? Ceritakan kronologinya agar Admin dapat menelusuri
                  dan memperbaiki.
                </p>
              </div>

              <form onSubmit={handleSubmitBug} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#0E1422]">
                      Judul Kendala *
                    </label>
                    <input
                      type="text"
                      required
                      value={bTitle}
                      onChange={(e) => setBTitle(e.target.value)}
                      placeholder="Contoh: Tombol Kirim Penawaran error 7.4.3 padahal lengkap"
                      className="w-full h-9 rounded-[4px] border border-[#D1D5DB] bg-white px-3"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#0E1422]">
                      Fitur / Menu *
                    </label>
                    <input
                      type="text"
                      required
                      value={bFeature}
                      onChange={(e) => setBFeature(e.target.value)}
                      placeholder="Contoh: Form Penawaran UMKM / Evaluasi / QC"
                      className="w-full h-9 rounded-[4px] border border-[#D1D5DB] bg-white px-3"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#0E1422]">
                      Kode Aturan Terkait (Opsional)
                    </label>
                    <input
                      type="text"
                      value={bRuleCode}
                      onChange={(e) => setBRuleCode(e.target.value)}
                      placeholder="Contoh: 7.4.3, BR-01, R-04"
                      className="w-full h-9 rounded-[4px] border border-[#D1D5DB] bg-white px-3 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#0E1422]">
                      URL / Path Halaman (Opsional)
                    </label>
                    <input
                      type="text"
                      value={bPageUrl}
                      onChange={(e) => setBPageUrl(e.target.value)}
                      placeholder="/umkm/rfq/RFQ-0007/penawaran"
                      className="w-full h-9 rounded-[4px] border border-[#D1D5DB] bg-white px-3 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#0E1422]">
                      Tingkat Dampak *
                    </label>
                    <select
                      value={bSeverity}
                      onChange={(e) =>
                        setBSeverity(
                          e.target.value as
                            "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
                        )
                      }
                      className="w-full h-9 rounded-[4px] border border-[#D1D5DB] bg-white px-3"
                    >
                      <option value="LOW">LOW — Tampilan / minor</option>
                      <option value="MEDIUM">MEDIUM — Mengganggu alur</option>
                      <option value="HIGH">HIGH — Fitur utama terhambat</option>
                      <option value="CRITICAL">
                        CRITICAL — Dana / data / akses salah
                      </option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-[#0E1422]">
                    Langkah yang Anda Lakukan (Kronologi) *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={bSteps}
                    onChange={(e) => setBSteps(e.target.value)}
                    placeholder="1. Buka menu ...\n2. Isi ...\n3. Klik tombol ..."
                    className="w-full rounded-[4px] border border-[#D1D5DB] bg-white p-2.5"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#0E1422]">
                      Hasil yang Diharapkan *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={bExpected}
                      onChange={(e) => setBExpected(e.target.value)}
                      placeholder="Apa yang seharusnya terjadi..."
                      className="w-full rounded-[4px] border border-[#D1D5DB] bg-white p-2.5"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#0E1422]">
                      Hasil Aktual / Bug yang Terjadi *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={bActual}
                      onChange={(e) => setBActual(e.target.value)}
                      placeholder="Pesan error atau perilaku aneh yang muncul..."
                      className="w-full rounded-[4px] border border-[#D1D5DB] bg-white p-2.5"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={submittingBug}
                    className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white hover:bg-[#2858B8]"
                  >
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                    {submittingBug ? "Mengirim Tiket..." : "Kirim Tiket Bug"}
                  </Button>
                </div>
              </form>
            </section>
          )}

          {/* Ticket List */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-heading text-sm font-semibold text-[#0E1422]">
                {isAdmin
                  ? "Antrean Seluruh Tiket Laporan Bug"
                  : "Riwayat Tiket yang Anda Kirim"}
              </h3>
              <select
                value={ticketStatusFilter}
                onChange={(e) => setTicketStatusFilter(e.target.value)}
                className="h-8 rounded-[4px] border border-[#E5E7EB] bg-white px-2.5 text-xs"
              >
                <option value="ALL">Semua Status ({tickets.length})</option>
                <option value="OPEN">OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] px-6 py-10 text-center text-xs text-[#5B6475]">
                Belum ada tiket laporan bug pada filter ini.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="rounded-[4px] border border-[#E5E7EB] bg-white p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-[#2862E0] bg-[#EFF4FE] px-1.5 py-0.5 rounded-[2px]">
                            {ticket.ticketNumber}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] ${
                              SEVERITY_STYLES[ticket.severity]
                            }`}
                          >
                            {ticket.severity}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] ${
                              STATUS_STYLES[ticket.status]
                            }`}
                          >
                            {ticket.status}
                          </span>
                          {ticket.relatedRuleCode && (
                            <button
                              type="button"
                              onClick={() =>
                                handleTraceRule(ticket.relatedRuleCode!)
                              }
                              className="font-mono text-[10px] font-semibold text-[#1D4ED8] underline"
                            >
                              Aturan {ticket.relatedRuleCode}
                            </button>
                          )}
                        </div>
                        <h4 className="font-heading text-sm font-semibold text-[#0E1422]">
                          {ticket.title}
                        </h4>
                        <p className="text-[11px] text-[#5B6475]">
                          {ticket.feature}
                          {ticket.pageUrl ? ` · ${ticket.pageUrl}` : ""} ·
                          Pelapor: {ticket.reporterEmail} ({ticket.reporterRole}
                          )
                        </p>
                      </div>
                      <span className="font-mono text-[10px] text-[#8B93A1]">
                        {new Date(ticket.createdAt).toLocaleString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="rounded-[4px] bg-[#FAFBFC] border border-[#E5E7EB] p-3 space-y-1">
                        <span className="font-semibold text-[#0E1422] block">
                          Langkah Kejadian
                        </span>
                        <p className="text-[#374151] whitespace-pre-line">
                          {ticket.stepsToReproduce}
                        </p>
                      </div>
                      <div className="rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] p-3 space-y-1">
                        <span className="font-semibold text-[#15803D] block">
                          Expected Result
                        </span>
                        <p className="text-[#166534] whitespace-pre-line">
                          {ticket.expectedBehavior}
                        </p>
                      </div>
                      <div className="rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] p-3 space-y-1">
                        <span className="font-semibold text-[#B91C1C] block">
                          Hasil Aktual / Bug
                        </span>
                        <p className="text-[#991B1B] whitespace-pre-line">
                          {ticket.actualBehavior}
                        </p>
                      </div>
                    </div>

                    {/* Admin response or editor */}
                    {isAdmin ? (
                      <div className="border-t border-[#E5E7EB] pt-3 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={
                              ticketDraftStatus[ticket.id] ?? ticket.status
                            }
                            onChange={(e) =>
                              setTicketDraftStatus((prev) => ({
                                ...prev,
                                [ticket.id]: e.target.value as
                                  | "OPEN"
                                  | "IN_PROGRESS"
                                  | "RESOLVED"
                                  | "CLOSED",
                              }))
                            }
                            className="h-8 rounded-[4px] border border-[#D1D5DB] bg-white px-2 text-xs font-medium"
                          >
                            <option value="OPEN">OPEN</option>
                            <option value="IN_PROGRESS">IN_PROGRESS</option>
                            <option value="RESOLVED">RESOLVED</option>
                            <option value="CLOSED">CLOSED</option>
                          </select>
                          <input
                            type="text"
                            value={
                              ticketDraftNotes[ticket.id] ??
                              ticket.adminNote ??
                              ""
                            }
                            onChange={(e) =>
                              setTicketDraftNotes((prev) => ({
                                ...prev,
                                [ticket.id]: e.target.value,
                              }))
                            }
                            placeholder="Tulis keterangan / tanggapan penyelesaian untuk pelapor..."
                            className="flex-1 min-w-[200px] h-8 rounded-[4px] border border-[#D1D5DB] px-3 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingTicketId === ticket.id}
                            onClick={() => handleUpdateTicket(ticket)}
                            className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
                          >
                            {savingTicketId === ticket.id
                              ? "Menyimpan..."
                              : "Simpan Tanggapan"}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      ticket.adminNote && (
                        <div className="rounded-[4px] border border-[#BFDBFE] bg-[#EFF4FE] p-3 text-[#1E3A8A]">
                          <strong className="block mb-0.5">
                            Tanggapan Admin:
                          </strong>
                          {ticket.adminNote}
                        </div>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= RULE TRACE MODAL ================= */}
      {tracedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setTracedEntry(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-[4px] border border-[#E5E7EB] bg-white overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] bg-[#FAFBFC] px-6 py-4">
              <div className="space-y-1">
                <span className="rounded-[2px] bg-[#EFF4FE] px-2 py-0.5 font-mono text-[11px] font-bold text-[#2862E0]">
                  {tracedEntry.ruleCode}
                </span>
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  {tracedEntry.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTracedEntry(null)}
                className="p-1 rounded-[4px] text-[#5B6475] hover:bg-[#E5E7EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
              <p className="text-[#0E1422] leading-relaxed">
                {tracedEntry.ruleDetail}
              </p>
              <div className="space-y-1">
                <strong className="block text-[#0E1422]">
                  Langkah Penggunaan:
                </strong>
                <ol className="list-decimal list-inside space-y-1 text-[#374151]">
                  {tracedEntry.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>
              <div className="rounded-[4px] border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-[#166534]">
                <strong className="block mb-0.5">Expected Result:</strong>
                {tracedEntry.expectedResult}
              </div>
              {tracedEntry.relatedCodes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[#5B6475]">Telusuri aturan lain:</span>
                  {tracedEntry.relatedCodes.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleTraceRule(code)}
                      className="rounded-[2px] border border-[#BFDBFE] bg-[#EFF4FE] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                    >
                      {code} <ArrowRight className="inline h-2.5 w-2.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] bg-[#FAFBFC] px-6 py-3">
              {!isAdmin && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => jumpToBugWithRule(tracedEntry)}
                  className="rounded-[4px] text-xs"
                >
                  Laporkan Kendala
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => setTracedEntry(null)}
                className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ADMIN FAQ EDITOR MODAL ================= */}
      {isAdmin && editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-[4px] border border-[#E5E7EB] bg-white overflow-hidden shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#FAFBFC] px-6 py-4">
              <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                {editId
                  ? `Edit Aturan ${fRuleCode}`
                  : "Tambah Aturan / FAQ Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1 rounded-[4px] text-[#5B6475] hover:bg-[#E5E7EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveEntry}
              className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Kode Aturan *
                  </label>
                  <input
                    required
                    value={fRuleCode}
                    onChange={(e) => setFRuleCode(e.target.value)}
                    placeholder="BR-01 / 7.4.3"
                    className="w-full h-9 rounded-[4px] border border-[#D1D5DB] px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Kategori *</label>
                  <input
                    required
                    value={fCategory}
                    onChange={(e) => setFCategory(e.target.value)}
                    className="w-full h-9 rounded-[4px] border border-[#D1D5DB] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Role *</label>
                  <select
                    value={fRoleScope}
                    onChange={(e) =>
                      setFRoleScope(
                        e.target.value as "UMKM" | "INDUSTRY" | "BOTH"
                      )
                    }
                    className="w-full h-9 rounded-[4px] border border-[#D1D5DB] px-3"
                  >
                    <option value="BOTH">UMKM & Industri</option>
                    <option value="UMKM">UMKM saja</option>
                    <option value="INDUSTRY">Industri saja</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Judul *</label>
                <input
                  required
                  value={fTitle}
                  onChange={(e) => setFTitle(e.target.value)}
                  className="w-full h-9 rounded-[4px] border border-[#D1D5DB] px-3"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Ringkasan *</label>
                <textarea
                  required
                  rows={2}
                  value={fSummary}
                  onChange={(e) => setFSummary(e.target.value)}
                  className="w-full rounded-[4px] border border-[#D1D5DB] p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Detail Aturan Lengkap *
                </label>
                <textarea
                  required
                  rows={3}
                  value={fRuleDetail}
                  onChange={(e) => setFRuleDetail(e.target.value)}
                  className="w-full rounded-[4px] border border-[#D1D5DB] p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Langkah Penggunaan (1 baris = 1 langkah) *
                </label>
                <textarea
                  required
                  rows={4}
                  value={fStepsText}
                  onChange={(e) => setFStepsText(e.target.value)}
                  className="w-full rounded-[4px] border border-[#D1D5DB] p-2.5"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Expected Result *
                </label>
                <textarea
                  required
                  rows={2}
                  value={fExpected}
                  onChange={(e) => setFExpected(e.target.value)}
                  className="w-full rounded-[4px] border border-[#D1D5DB] p-2.5"
                />
              </div>

              {/* Dynamic What-If Editor */}
              <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#92400E]">
                    Daftar Skenario What-If
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setFWhatIfs((prev) => [
                        ...prev,
                        { condition: "", cause: "", steps: [""] },
                      ])
                    }
                    className="rounded-[4px] text-[11px]"
                  >
                    + Tambah What-If
                  </Button>
                </div>
                {fWhatIfs.map((wif, idx) => (
                  <div
                    key={idx}
                    className="rounded-[4px] border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-mono text-[10px] font-bold text-[#92400E]">
                        WHAT-IF #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFWhatIfs((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-[11px] font-semibold text-[#B91C1C]"
                      >
                        Hapus
                      </button>
                    </div>
                    <input
                      value={wif.condition}
                      onChange={(e) =>
                        setFWhatIfs((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, condition: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Kondisi error / tombol terkunci"
                      className="w-full h-8 rounded-[4px] border border-[#D1D5DB] bg-white px-2.5"
                    />
                    <input
                      value={wif.cause}
                      onChange={(e) =>
                        setFWhatIfs((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, cause: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Penyebab"
                      className="w-full h-8 rounded-[4px] border border-[#D1D5DB] bg-white px-2.5"
                    />
                    <textarea
                      rows={2}
                      value={wif.steps.join("\n")}
                      onChange={(e) =>
                        setFWhatIfs((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, steps: e.target.value.split("\n") }
                              : item
                          )
                        )
                      }
                      placeholder="Langkah penanganan (1 baris = 1 langkah)"
                      className="w-full rounded-[4px] border border-[#D1D5DB] bg-white p-2"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-[#E5E7EB] pt-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Aturan Terkait (pisah koma)
                  </label>
                  <input
                    value={fRelatedText}
                    onChange={(e) => setFRelatedText(e.target.value)}
                    placeholder="BR-01, BR-12"
                    className="w-full h-9 rounded-[4px] border border-[#D1D5DB] px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Path Menu Terkait
                  </label>
                  <input
                    value={fRouteHref}
                    onChange={(e) => setFRouteHref(e.target.value)}
                    placeholder="/umkm/rfq"
                    className="w-full h-9 rounded-[4px] border border-[#D1D5DB] px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Urutan</label>
                  <input
                    type="number"
                    min="0"
                    value={fSortOrder}
                    onChange={(e) => setFSortOrder(e.target.value)}
                    className="w-full h-9 rounded-[4px] border border-[#D1D5DB] px-3 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-[4px] text-xs"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingEntry}
                  className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
                >
                  {savingEntry ? "Menyimpan..." : "Simpan Panduan"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= ADMIN DELETE CONFIRM MODAL ================= */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h3 className="font-heading text-base font-semibold text-[#0E1422]">
              Hapus Panduan {deleteTarget.ruleCode}?
            </h3>
            <p className="text-xs text-[#5B6475]">
              Aturan <strong>{deleteTarget.title}</strong> akan dihapus dari
              halaman FAQ UMKM dan Industri.
            </p>
            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDeleteTarget(null)}
                className="rounded-[4px] text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleConfirmDelete}
                className="rounded-[4px] text-xs font-semibold"
              >
                Ya, Hapus
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
