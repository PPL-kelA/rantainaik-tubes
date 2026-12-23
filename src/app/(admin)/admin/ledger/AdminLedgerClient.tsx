"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/ui";
import { SearchBar } from "@/components/ui/search-bar";

type LedgerEntryType =
  | "FUND_IN"
  | "HOLD"
  | "RELEASE"
  | "REFUND"
  | "FEE"
  | "COMPENSATION"
  | "REVERSAL";

interface LedgerEntry {
  id: string;
  idempotencyKey: string;
  type: LedgerEntryType;
  orderNumber: string;
  rfqTitle: string;
  payerName: string;
  payeeName: string;
  amount: string;
  createdAt: string;
}

interface AdminLedgerClientProps {
  ledger: LedgerEntry[];
  totalHeld: string;
  totals: {
    deposit: string;
    released: string;
    commission: string;
    refunded: string;
  };
}

const typeLabels: Record<LedgerEntryType, string> = {
  FUND_IN: "Dana masuk",
  HOLD: "Penahanan",
  RELEASE: "Pencairan",
  REFUND: "Pengembalian",
  FEE: "Biaya platform",
  COMPENSATION: "Kompensasi",
  REVERSAL: "Pembalikan",
};

function formatRupiah(value: bigint) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function AdminLedgerClient({
  ledger,
  totalHeld,
  totals,
}: AdminLedgerClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<LedgerEntryType | "ALL">("ALL");
  const totalDeposit = BigInt(totals.deposit);
  const totalReleased = BigInt(totals.released);
  const totalCommission = BigInt(totals.commission);
  const totalRefunded = BigInt(totals.refunded);
  const heldBalance = BigInt(totalHeld);
  const difference =
    totalDeposit -
    totalReleased -
    totalCommission -
    totalRefunded -
    heldBalance;
  const isBalanced = difference === BigInt(0);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("id-ID");
    return ledger.filter((entry) => {
      const matchesSearch =
        query.length === 0 ||
        [
          entry.idempotencyKey,
          entry.orderNumber,
          entry.rfqTitle,
          entry.payerName,
          entry.payeeName,
        ].some((value) => value.toLocaleLowerCase("id-ID").includes(query));
      return (
        matchesSearch && (typeFilter === "ALL" || entry.type === typeFilter)
      );
    });
  }, [ledger, searchQuery, typeFilter]);

  return (
    <div className="bg-white">
      <PageHeader
        title="Buku Besar Escrow & Rekonsiliasi"
        description="Mutasi aktual dari ledger escrow append-only, beserta saldo yang masih tertahan."
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status="LEDGER AKTUAL" variant="default" />
            <span className="font-mono text-xs text-[#5B6475]">
              500 mutasi terbaru
            </span>
          </div>
        }
      />

      <div className="border-b border-[#E5E7EB] bg-white px-6 py-4">
        <SearchBar
          placeholder="Cari kunci idempotensi, nomor order, RFQ, atau organisasi..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          onClear={() => setSearchQuery("")}
          aria-label="Cari mutasi buku besar"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#FAFBFC] px-6 py-3 text-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#2862E0]" />
          <span className="font-medium text-[#0E1422]">
            Dana masuk {formatRupiah(totalDeposit)} = pencairan{" "}
            {formatRupiah(totalReleased)} + biaya platform{" "}
            {formatRupiah(totalCommission)} + refund{" "}
            {formatRupiah(totalRefunded)} + tertahan {formatRupiah(heldBalance)}
          </span>
        </div>
        <span
          className={`rounded-[2px] px-2 py-1 font-mono text-[10px] font-bold ${
            isBalanced
              ? "bg-[#F0FDF4] text-[#15803D]"
              : "bg-[#FEF2F2] text-[#B91C1C]"
          }`}
        >
          {isBalanced
            ? "REKONSILIASI SEIMBANG"
            : `SELISIH ${formatRupiah(difference)}`}
        </span>
      </div>

      <div className="grid grid-cols-2 border-b border-[#E5E7EB] md:grid-cols-4">
        <SummaryCard label="Dana masuk" value={formatRupiah(totalDeposit)} />
        <SummaryCard
          label="Pencairan ke UMKM"
          value={formatRupiah(totalReleased)}
        />
        <SummaryCard
          label="Biaya platform"
          value={formatRupiah(totalCommission)}
        />
        <SummaryCard
          label="Saldo tertahan"
          value={formatRupiah(heldBalance)}
          icon={<Lock className="h-4 w-4 text-[#B45309]" />}
        />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] px-6 py-3">
        {(["ALL", "FUND_IN", "RELEASE", "FEE", "REFUND"] as const).map(
          (type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTypeFilter(type)}
              className={`rounded px-3 py-2 text-xs font-semibold ${
                typeFilter === type
                  ? "bg-[#2862E0] text-white"
                  : "bg-[#F3F4F6] text-[#5B6475]"
              }`}
            >
              {type === "ALL" ? "Semua" : typeLabels[type]}
            </button>
          )
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-[#5B6475]">
          <thead className="border-b border-[#E5E7EB] bg-[#FAFBFC] text-[11px] font-semibold uppercase">
            <tr>
              <th className="px-6 py-3">Tanggal</th>
              <th className="px-4 py-3">Idempotensi / Order</th>
              <th className="px-4 py-3">Tipe</th>
              <th className="px-4 py-3">Alur pembayaran</th>
              <th className="px-6 py-3 text-right">Nominal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {filteredEntries.map((entry) => (
              <tr key={entry.id} className="hover:bg-[#FAFBFC]">
                <td className="whitespace-nowrap px-6 py-4 font-mono text-[11px]">
                  {new Intl.DateTimeFormat("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Jakarta",
                  }).format(new Date(entry.createdAt))}
                </td>
                <td className="px-4 py-4">
                  <span className="block font-mono text-xs font-semibold text-[#0E1422]">
                    {entry.idempotencyKey}
                  </span>
                  <span className="text-[11px]">
                    {entry.orderNumber} · {entry.rfqTitle}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-4 font-mono font-semibold text-[#2862E0]">
                  {typeLabels[entry.type]}
                </td>
                <td className="px-4 py-4">
                  <div className="font-medium text-[#0E1422]">
                    {entry.payerName}
                  </div>
                  <div className="text-[#8B93A1]">→ {entry.payeeName}</div>
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-right font-mono font-semibold text-[#0E1422]">
                  {formatRupiah(BigInt(entry.amount))}
                </td>
              </tr>
            ))}
            {filteredEntries.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center">
                  Tidak ada mutasi yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
}) {
  return (
    <div className="border-r border-[#E5E7EB] p-5 last:border-r-0">
      <div className="flex items-center justify-between text-xs text-[#5B6475]">
        <span>{label}</span>
        {icon}
      </div>
      <p className="mt-2 font-mono text-xl font-bold text-[#0E1422]">{value}</p>
    </div>
  );
}
