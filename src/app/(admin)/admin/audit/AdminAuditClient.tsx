"use client";

import React, { useMemo, useState } from "react";
import { Search, ChevronDown, ChevronRight } from "lucide-react";

export interface SerializedAuditLog {
  id: string;
  entity: string;
  entityId: string;
  action: string;
  actorLabel: string;
  details: string | null;
  createdAt: string;
}

export function AdminAuditClient({ logs }: { logs: SerializedAuditLog[] }) {
  const [query, setQuery] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const entities = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entity))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (entityFilter !== "ALL" && log.entity !== entityFilter) return false;
      if (!q) return true;
      return (
        log.entity.toLowerCase().includes(q) ||
        log.entityId.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.actorLabel.toLowerCase().includes(q) ||
        (log.details?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [logs, query, entityFilter]);

  return (
    <div className="divide-y divide-[#E5E7EB]">
      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 px-6 py-4 bg-[#FAFBFC]">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B93A1]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari aksi, ID entitas, email aktor, atau isi detail..."
            className="w-full h-9 rounded-[4px] border border-[#E5E7EB] bg-white pl-9 pr-3 text-xs text-[#0E1422] focus:border-[#2862E0] focus:outline-none focus:ring-1 focus:ring-[#2862E0]"
          />
        </div>
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          aria-label="Filter entitas audit log"
          className="h-9 rounded-[4px] border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#0E1422] focus:border-[#2862E0] focus:outline-none"
        >
          <option value="ALL">Semua Entitas ({logs.length})</option>
          {entities.map((entity) => (
            <option key={entity} value={entity}>
              {entity}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-white text-[#5B6475]">
              <th className="w-8 py-3 pl-6 pr-2" aria-label="Detail" />
              <th className="py-3 px-3 font-medium">Waktu</th>
              <th className="py-3 px-3 font-medium">Entitas</th>
              <th className="py-3 px-3 font-medium">Aksi</th>
              <th className="py-3 px-3 font-medium">Aktor</th>
              <th className="py-3 pl-3 pr-6 font-medium">ID Entitas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-6 py-12 text-center text-xs text-[#5B6475]"
                >
                  Tidak ada catatan audit log yang cocok dengan filter.
                </td>
              </tr>
            ) : (
              filtered.map((log) => {
                const isOpen = expandedId === log.id;
                return (
                  <React.Fragment key={log.id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : log.id)}
                      className="cursor-pointer hover:bg-[#FAFBFC] transition-colors"
                    >
                      <td className="py-3 pl-6 pr-2 text-[#8B93A1]">
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#5B6475] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-3 px-3">
                        <span className="rounded-[2px] bg-[#F1F3F5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#374151]">
                          {log.entity}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-[#0E1422]">
                        {log.action}
                      </td>
                      <td className="py-3 px-3 text-[#374151]">
                        {log.actorLabel}
                      </td>
                      <td className="py-3 pl-3 pr-6 font-mono text-[11px] text-[#5B6475]">
                        {log.entityId}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-[#FAFBFC]">
                        <td colSpan={6} className="px-10 py-3">
                          <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5B6475] mb-1">
                            Detail Metadata
                          </span>
                          <pre className="overflow-x-auto rounded-[4px] border border-[#E5E7EB] bg-white p-3 font-mono text-[11px] text-[#0E1422]">
                            {log.details ?? "Tidak ada detail tambahan."}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
