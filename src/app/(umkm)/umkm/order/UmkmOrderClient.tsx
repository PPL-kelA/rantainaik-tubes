"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import {
  markOrderShippedAction,
  savePayoutAccountAction,
  updateUmkmMilestoneAction,
} from "@/modules/escrow/actions";
import {
  OrderReviewPanel,
  type SerializedReview,
} from "@/components/domain/OrderReviewPanel";

export interface UmkmOrderViewItem {
  id: string;
  orderNumber: string;
  rfqNumber: string;
  rfqTitle: string;
  buyerName?: string;
  status: string;
  escrowStatus: string;
  totalAmount: string;
  escrowBalance: string;
  milestones: Array<{
    id: string;
    stage: string;
    status: string;
    evidenceUrl: string | null;
    evidenceNote: string | null;
    completedAt: string | null;
  }>;
  reviews?: SerializedReview[];
}

export interface UmkmPayoutAccountView {
  bank: string;
  accountNumber: string;
  ownerName: string;
}

const formatMoney = (val: string) => Number(val).toLocaleString("id-ID");

export function UmkmOrderClient({
  orders,
  payoutAccount,
}: {
  orders: UmkmOrderViewItem[];
  payoutAccount: UmkmPayoutAccountView | null;
}) {
  const router = useRouter();
  const [bank, setBank] = useState(payoutAccount?.bank ?? "BCA");
  const [accountNumber, setAccountNumber] = useState(
    payoutAccount?.accountNumber ?? ""
  );
  const [ownerName, setOwnerName] = useState(payoutAccount?.ownerName ?? "");
  const [isEditingBank, setIsEditingBank] = useState(!payoutAccount);
  const [savingBank, setSavingBank] = useState(false);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [activeMilestone, setActiveMilestone] = useState<{
    id: string;
    stage: string;
    orderNumber: string;
  } | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [busyMilestone, setBusyMilestone] = useState(false);
  const [shipTarget, setShipTarget] = useState<{
    id: string;
    orderNumber: string;
  } | null>(null);
  const [shippingNote, setShippingNote] = useState("");
  const [busyShip, setBusyShip] = useState(false);

  async function handleConfirmShip(e: React.FormEvent) {
    e.preventDefault();
    if (!shipTarget) return;
    setBusyShip(true);
    setNotice(null);
    const res = await markOrderShippedAction({
      orderId: shipTarget.id,
      shippingNote: shippingNote.trim() || undefined,
    });
    setBusyShip(false);
    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }
    setShipTarget(null);
    setShippingNote("");
    setNotice({
      kind: "success",
      text: `Order ${shipTarget.orderNumber} berhasil ditandai dikirim (SHIPPED). Menunggu konfirmasi penerimaan & QC pembeli.`,
    });
    router.refresh();
  }

  async function handleSaveBank(e: React.FormEvent) {
    e.preventDefault();
    setSavingBank(true);
    setNotice(null);
    const res = await savePayoutAccountAction({
      bank,
      accountNumber,
      ownerName,
    });
    setSavingBank(false);
    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }
    setIsEditingBank(false);
    setNotice({
      kind: "success",
      text: "Rekening pencairan UMKM berhasil disimpan.",
    });
    router.refresh();
  }

  async function handleSubmitMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMilestone) return;
    setBusyMilestone(true);
    setNotice(null);
    const res = await updateUmkmMilestoneAction({
      milestoneId: activeMilestone.id,
      evidenceUrl: evidenceUrl.trim() || undefined,
      evidenceNote: evidenceNote.trim() || undefined,
    });
    setBusyMilestone(false);
    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }
    setActiveMilestone(null);
    setEvidenceUrl("");
    setEvidenceNote("");
    setNotice({
      kind: "success",
      text: `Progres milestone ${activeMilestone.stage} berhasil dilaporkan ke pembeli.`,
    });
    router.refresh();
  }

  return (
    <main className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      <div className="p-6">
        <PageHeader
          title="Order & Dana Escrow"
          category="Produksi & Pencairan"
          description="Pantau sub-order, laporkan progres milestone produksi, dan kelola rekening pencairan Anda."
          className="border-b-0 pb-0"
        />
      </div>

      {notice && (
        <div
          className={`px-6 py-3 text-xs font-medium flex items-center justify-between ${
            notice.kind === "success"
              ? "bg-[#DCFCE7] text-[#166534]"
              : "bg-[#FEF2F2] text-[#B91C1C]"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Rekening Pencairan UMKM (T14) */}
      <section className="p-6 bg-[#FAFBFC] space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0E1422]">
            Rekening Pencairan Dana (UMKM)
          </h2>
          <p className="text-xs text-[#5B6475]">
            Pencairan escrow tahap 1 (30%) dan tahap 2 (70%) setelah dipotong
            komisi platform dicatat ke rekening ini.
          </p>
        </div>
        <form
          onSubmit={handleSaveBank}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-center"
        >
          <input
            type="text"
            required
            disabled={!isEditingBank || savingBank}
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            placeholder="Nama Bank (mis. BCA)"
            className="sm:col-span-3 h-9 rounded-[4px] border border-[#8B93A1] bg-white px-3 disabled:bg-[#F1F3F5] disabled:text-[#5B6475] disabled:cursor-not-allowed"
          />
          <input
            type="text"
            required
            disabled={!isEditingBank || savingBank}
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="Nomor Rekening"
            className="sm:col-span-3 h-9 rounded-[4px] border border-[#8B93A1] bg-white px-3 font-mono disabled:bg-[#F1F3F5] disabled:text-[#5B6475] disabled:cursor-not-allowed"
          />
          <input
            type="text"
            required
            disabled={!isEditingBank || savingBank}
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Nama Pemilik Rekening"
            className="sm:col-span-3 h-9 rounded-[4px] border border-[#8B93A1] bg-white px-3 disabled:bg-[#F1F3F5] disabled:text-[#5B6475] disabled:cursor-not-allowed"
          />
          <div className="sm:col-span-3 flex gap-2">
            {isEditingBank ? (
              <>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingBank}
                  className="flex-1 h-9 rounded-[4px] text-xs font-semibold"
                >
                  {savingBank ? "Menyimpan..." : "Simpan Rekening"}
                </Button>
                {payoutAccount && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={savingBank}
                    onClick={() => {
                      setBank(payoutAccount.bank);
                      setAccountNumber(payoutAccount.accountNumber);
                      setOwnerName(payoutAccount.ownerName);
                      setIsEditingBank(false);
                    }}
                    className="h-9 rounded-[4px] text-xs"
                  >
                    Batal
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsEditingBank(true)}
                className="w-full h-9 rounded-[4px] text-xs font-semibold"
              >
                Edit Rekening
              </Button>
            )}
          </div>
        </form>
      </section>

      {/* Daftar Sub-Order */}
      {orders.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-[#5B6475]">
          Belum ada sub-order untuk organisasi ini.
        </div>
      ) : (
        orders.map((order) => (
          <section key={order.id} className="px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#2862E0] bg-[#EFF4FE] px-2 py-0.5 rounded-[2px]">
                    {order.orderNumber}
                  </span>
                  <span className="font-mono text-xs text-[#5B6475]">
                    {order.rfqNumber}
                  </span>
                </div>
                <h2 className="mt-1 font-heading text-lg font-semibold text-[#0E1422]">
                  {order.rfqTitle}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={order.status} />
                <StatusBadge status={order.escrowStatus}>
                  Escrow: {order.escrowStatus}
                </StatusBadge>
                {["MATERIAL_READY", "IN_PRODUCTION", "READY_TO_SHIP"].includes(
                  order.status
                ) && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setShipTarget({
                        id: order.id,
                        orderNumber: order.orderNumber,
                      });
                      setShippingNote("");
                    }}
                    className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
                  >
                    Tandai Sudah Dikirim
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#FAFBFC] border border-[#E5E7EB] rounded-[4px] p-3.5 text-xs">
              <div>
                <span className="text-[#5B6475] block">Nilai Kontrak:</span>
                <span className="font-mono font-bold text-[#0E1422]">
                  Rp{formatMoney(order.totalAmount)}
                </span>
              </div>
              <div>
                <span className="text-[#5B6475] block">
                  Saldo Tertahan Escrow:
                </span>
                <span className="font-mono font-semibold text-[#0E1422]">
                  Rp{formatMoney(order.escrowBalance)}
                </span>
              </div>
              <div>
                <span className="text-[#5B6475] block">Sudah Dirilis:</span>
                <span className="font-mono font-semibold text-[#15803D]">
                  Rp
                  {formatMoney(
                    String(
                      Math.max(
                        0,
                        Number(order.totalAmount) - Number(order.escrowBalance)
                      )
                    )
                  )}
                </span>
              </div>
            </div>

            <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-[4px]">
              {order.milestones.map((milestone) => (
                <div
                  key={milestone.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0E1422]">
                      {milestone.stage}
                    </p>
                    {milestone.evidenceNote && (
                      <p className="text-[#5B6475]">{milestone.evidenceNote}</p>
                    )}
                    {milestone.evidenceUrl && (
                      <a
                        href={milestone.evidenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#2862E0] underline inline-block"
                      >
                        Lihat bukti milestone →
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={milestone.status} />
                    {order.escrowStatus !== "AWAITING_FUNDING" &&
                      milestone.status !== "RELEASED" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setActiveMilestone({
                              id: milestone.id,
                              stage: milestone.stage,
                              orderNumber: order.orderNumber,
                            });
                            setEvidenceUrl(milestone.evidenceUrl ?? "");
                            setEvidenceNote(milestone.evidenceNote ?? "");
                          }}
                          className="rounded-[4px] text-xs"
                        >
                          Laporkan Progres
                        </Button>
                      )}
                  </div>
                </div>
              ))}
            </div>

            {(order.status === "COMPLETED" || (order.reviews?.length ?? 0) > 0) && (
              <OrderReviewPanel
                orderId={order.id}
                orderNumber={order.orderNumber}
                orderStatus={order.status}
                counterpartyName={order.buyerName ?? "Pembeli Industri"}
                viewerRole="UMKM"
                initialReviews={order.reviews ?? []}
              />
            )}
          </section>
        ))
      )}

      {/* Modal Konfirmasi Pengiriman Order (SHIPPED) */}
      {shipTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <div className="border-b border-[#E5E7EB] pb-3">
              <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                Tandai Pesanan Sudah Dikirim?
              </h3>
              <p className="text-xs text-[#5B6475]">{shipTarget.orderNumber}</p>
            </div>
            <form onSubmit={handleConfirmShip} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  No. Resi / Catatan Pengiriman (Opsional)
                </label>
                <input
                  type="text"
                  value={shippingNote}
                  onChange={(e) => setShippingNote(e.target.value)}
                  placeholder="Contoh: JNE Trucking KRG998877 / Kurir internal"
                  className="w-full h-9 rounded-[4px] border border-[#8B93A1] px-3"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busyShip}
                  onClick={() => setShipTarget(null)}
                  className="rounded-[4px] text-xs"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyShip}
                  className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
                >
                  {busyShip ? "Memproses..." : "Ya, Tandai Dikirim"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Laporkan Progres Milestone */}
      {activeMilestone && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <div className="border-b border-[#E5E7EB] pb-3">
              <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                Laporkan Progres Milestone
              </h3>
              <p className="text-xs text-[#5B6475]">
                {activeMilestone.orderNumber} · {activeMilestone.stage}
              </p>
            </div>
            <form onSubmit={handleSubmitMilestone} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  URL Foto Bukti / Nota (Opsional)
                </label>
                <input
                  type="url"
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-9 rounded-[4px] border border-[#8B93A1] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Catatan Progres
                </label>
                <textarea
                  rows={3}
                  value={evidenceNote}
                  onChange={(e) => setEvidenceNote(e.target.value)}
                  placeholder="Mis. Bahan katun TC 140 gsm sudah tiba di workshop."
                  className="w-full rounded-[4px] border border-[#8B93A1] p-2.5"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveMilestone(null)}
                  className="rounded-[4px] text-xs"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyMilestone}
                  className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
                >
                  {busyMilestone ? "Menyimpan..." : "Simpan Progres"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
