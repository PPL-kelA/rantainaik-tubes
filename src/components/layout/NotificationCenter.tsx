"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Bell,
  CheckCheck,
  Mail,
  MailOpen,
  RefreshCw,
  X,
  ArrowRight,
  Clock,
} from "lucide-react";
import { getMyNotificationsAction } from "@/modules/notifications/actions";
import type { InboxNotification } from "@/modules/notifications/service";
import { Button } from "@/components/ui";

const CATEGORY_STYLES: Record<string, string> = {
  UNDANGAN: "bg-[#EFF4FE] text-[#1D4ED8]",
  ADDENDUM: "bg-[#FEF3C7] text-[#92400E]",
  PENAWARAN: "bg-[#EFF4FE] text-[#1E40AF]",
  SAMPEL: "bg-[#F3E8FF] text-[#6B21A8]",
  ORDER: "bg-[#F1F3F5] text-[#374151]",
  MILESTONE: "bg-[#EFF4FE] text-[#1E40AF]",
  QC: "bg-[#DCFCE7] text-[#15803D]",
  ULASAN: "bg-[#FEF3C7] text-[#92400E]",
  TIKET: "bg-[#FEE2E2] text-[#B91C1C]",
  ESCROW: "bg-[#DCFCE7] text-[#15803D]",
  SENGKETA: "bg-[#FEE2E2] text-[#B91C1C]",
  AKUN: "bg-[#F1F3F5] text-[#374151]",
};

export const NOTIF_REFRESH_EVENT = "rn-notif-refresh";

const READ_STORAGE_EVENT = "rn-notif-read-change";

function readKeyForUser(userId?: string) {
  return `rn-notif-read:${userId || "anon"}`;
}

function subscribeReadStore(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(READ_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(READ_STORAGE_EVENT, callback);
  };
}

export function NotificationCenter() {
  const { data: session, status } = useSession();
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [selected, setSelected] = useState<InboxNotification | null>(null);
  const [filterTab, setFilterTab] = useState<"ALL" | "UNREAD">("ALL");
  const [loading, setLoading] = useState(false);

  const storageKey = readKeyForUser(session?.user?.id);

  const getReadSnapshot = useCallback(() => {
    if (typeof window === "undefined" || status !== "authenticated") {
      return "[]";
    }
    try {
      return window.localStorage.getItem(storageKey) ?? "[]";
    } catch {
      return "[]";
    }
  }, [status, storageKey]);

  const rawReadIds = useSyncExternalStore(
    subscribeReadStore,
    getReadSnapshot,
    () => "[]"
  );

  const readIds = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(rawReadIds);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === "string")
        : [];
    } catch {
      return [];
    }
  }, [rawReadIds]);

  const fetchItems = useCallback(async () => {
    if (status !== "authenticated") return;
    setLoading(true);
    try {
      const res = await getMyNotificationsAction();
      if (res.success) {
        setItems(res.items);
      }
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    const load = () => {
      getMyNotificationsAction()
        .then((res) => {
          if (active && res.success) {
            setItems(res.items);
          }
        })
        .catch(() => {
          // ignore initial fetch error; user can retry via refresh button
        });
    };
    load();
    window.addEventListener(NOTIF_REFRESH_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(NOTIF_REFRESH_EVENT, load);
    };
  }, [status]);

  const persistRead = (next: string[]) => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(READ_STORAGE_EVENT));
    } catch {
      // ignore storage errors
    }
  };

  const markRead = (id: string) => {
    if (!readIds.includes(id)) {
      persistRead([...readIds, id]);
    }
  };

  const markAllRead = () => {
    persistRead(Array.from(new Set([...readIds, ...items.map((i) => i.id)])));
  };

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.includes(item.id)).length,
    [items, readIds]
  );

  const visibleItems = useMemo(
    () =>
      filterTab === "UNREAD"
        ? items.filter((item) => !readIds.includes(item.id))
        : items,
    [items, filterTab, readIds]
  );

  const openNotification = (item: InboxNotification) => {
    markRead(item.id);
    setSelected(item);
    setInboxOpen(false);
  };

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  if (status !== "authenticated") {
    return null;
  }

  return (
    <>
      {/* Bell Trigger */}
      <button
        type="button"
        aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
        onClick={() => {
          setInboxOpen(true);
          fetchItems();
        }}
        className="relative flex h-8 w-8 items-center justify-center rounded-[4px] text-[#5B6475] hover:bg-[#FAFBFC] hover:text-[#0E1422] transition-colors focus:outline-none focus:ring-1 focus:ring-[#2862E0]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-[2px] bg-[#2862E0] px-1 font-mono text-[9px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Inbox Modal / Drawer (Email-style List) */}
      {inboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-start bg-black/40 p-3 sm:p-6"
          onClick={() => setInboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Kotak Masuk Notifikasi"
        >
          <div
            className="w-full max-w-md max-h-[85vh] flex flex-col rounded-[4px] border border-[#E5E7EB] bg-white overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3 bg-[#FAFBFC]">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#2862E0]" />
                <h2 className="font-heading text-sm font-semibold text-[#0E1422]">
                  Kotak Masuk Notifikasi
                </h2>
                {unreadCount > 0 && (
                  <span className="font-mono text-[10px] font-bold bg-[#EFF4FE] text-[#2862E0] px-1.5 py-0.5 rounded-[2px]">
                    {unreadCount} baru
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Muat ulang"
                  onClick={fetchItems}
                  className="p-1.5 rounded-[4px] text-[#5B6475] hover:bg-[#E5E7EB]/50 hover:text-[#0E1422]"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  title="Tutup"
                  onClick={() => setInboxOpen(false)}
                  className="p-1.5 rounded-[4px] text-[#5B6475] hover:bg-[#E5E7EB]/50 hover:text-[#0E1422]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 bg-white">
              <div className="flex items-center gap-5 text-xs">
                <button
                  type="button"
                  onClick={() => setFilterTab("ALL")}
                  className={`py-2.5 border-b-2 font-medium ${
                    filterTab === "ALL"
                      ? "border-[#2862E0] text-[#0E1422] font-semibold"
                      : "border-transparent text-[#5B6475]"
                  }`}
                >
                  Semua ({items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTab("UNREAD")}
                  className={`py-2.5 border-b-2 font-medium ${
                    filterTab === "UNREAD"
                      ? "border-[#2862E0] text-[#0E1422] font-semibold"
                      : "border-transparent text-[#5B6475]"
                  }`}
                >
                  Belum Dibaca ({unreadCount})
                </button>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2862E0] hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Tandai semua
                </button>
              )}
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#E5E7EB]">
              {visibleItems.length === 0 ? (
                <div className="px-6 py-12 text-center text-xs text-[#5B6475]">
                  {loading
                    ? "Memuat notifikasi..."
                    : "Belum ada notifikasi pada kategori ini."}
                </div>
              ) : (
                visibleItems.map((item) => {
                  const isRead = readIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openNotification(item)}
                      className={`w-full text-left px-4 py-3.5 transition-colors hover:bg-[#FAFBFC] space-y-1.5 ${
                        isRead ? "bg-white" : "bg-[#EFF4FE]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isRead ? (
                            <MailOpen className="h-3.5 w-3.5 text-[#8B93A1] shrink-0" />
                          ) : (
                            <span className="h-2 w-2 rounded-full bg-[#2862E0] shrink-0" />
                          )}
                          <span className="truncate text-[11px] font-medium text-[#5B6475]">
                            Dari: {item.sender}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#8B93A1] shrink-0">
                          {formatTime(item.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            isRead
                              ? "font-medium text-[#0E1422]"
                              : "font-semibold text-[#0E1422]"
                          }`}
                        >
                          {item.subject}
                        </p>
                        <span
                          className={`font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded-[2px] shrink-0 ${
                            CATEGORY_STYLES[item.category] ??
                            "bg-[#F1F3F5] text-[#374151]"
                          }`}
                        >
                          {item.category}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#5B6475] line-clamp-1">
                        {item.preview}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Large Email Reader Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selected.subject}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-[4px] border border-[#E5E7EB] bg-white overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Email Top Bar */}
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] bg-[#FAFBFC] px-6 py-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-[2px] ${
                      CATEGORY_STYLES[selected.category] ??
                      "bg-[#F1F3F5] text-[#374151]"
                    }`}
                  >
                    {selected.category}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#5B6475]">
                    <Clock className="h-3 w-3" />
                    {formatTime(selected.createdAt)}
                  </span>
                </div>
                <h3 className="font-heading text-lg font-semibold text-[#0E1422] leading-snug">
                  {selected.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Tutup pesan"
                className="p-1.5 rounded-[4px] text-[#5B6475] hover:bg-[#E5E7EB]/60 hover:text-[#0E1422]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Email Metadata */}
            <div className="border-b border-[#E5E7EB] px-6 py-3 bg-white text-xs space-y-1">
              <div className="flex gap-2">
                <span className="w-16 text-[#8B93A1] shrink-0">Dari</span>
                <span className="font-semibold text-[#0E1422]">
                  {selected.sender}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="w-16 text-[#8B93A1] shrink-0">Untuk</span>
                <span className="text-[#0E1422]">{selected.recipient}</span>
              </div>
            </div>

            {/* Email Body (scrollable) */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm">
              <p className="text-[#0E1422] leading-relaxed whitespace-pre-line">
                {selected.body}
              </p>

              {/* Optional Structured Table */}
              {selected.rows.length > 0 && (
                <div className="overflow-x-auto rounded-[4px] border border-[#E5E7EB]">
                  <table className="w-full border-collapse text-xs">
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {selected.rows.map((row) => (
                        <tr key={row.label}>
                          <th className="w-40 bg-[#FAFBFC] px-4 py-2.5 text-left font-medium text-[#5B6475]">
                            {row.label}
                          </th>
                          <td className="px-4 py-2.5 font-medium text-[#0E1422]">
                            {row.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Optional Image Preview */}
              {selected.imageUrl && (
                <div className="space-y-1.5">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5B6475] block">
                    Lampiran Gambar
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selected.imageUrl}
                    alt={selected.subject}
                    className="max-h-64 rounded-[4px] border border-[#E5E7EB] object-contain"
                  />
                </div>
              )}
            </div>

            {/* Email Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#FAFBFC] px-6 py-3.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelected(null);
                  setInboxOpen(true);
                }}
                className="rounded-[4px] text-xs"
              >
                ← Kembali ke Kotak Masuk
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelected(null)}
                  className="rounded-[4px] text-xs"
                >
                  Tutup
                </Button>
                {selected.actionHref && selected.actionLabel && (
                  <Button
                    type="button"
                    size="sm"
                    asChild
                    className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white hover:bg-[#2858B8]"
                  >
                    <Link
                      href={selected.actionHref}
                      onClick={() => setSelected(null)}
                    >
                      {selected.actionLabel}
                      <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
