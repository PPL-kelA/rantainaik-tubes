"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import {
  markOrderShippedAction,
  resetUmkmMilestoneAction,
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
    status: string;
  } | null>(null);
  const [milestoneStatusChoice, setMilestoneStatusChoice] = useState<
    "IN_PRODUCTION" | "QC"
  >("IN_PRODUCTION");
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
      text: `Order ${shipTarget.orderNumber} berhasil ditandai dikirim. Menunggu konfirmasi penerimaan & QC pembeli.`,
    });
    window.dispatchEvent(new Event("rn-notif-refresh"));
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
    window.dispatchEvent(new Event("rn-notif-refresh"));
    router.refresh();
  }

  async function handleSubmitMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMilestone) return;
    setBusyMilestone(true);
    setNotice(null);
    const res = await updateUmkmMilestoneAction({
      milestoneId: activeMilestone.id,
      milestoneStatus: milestoneStatusChoice,
      evidenceUrl: evidenceUrl.trim() || undefined,
      evidenceNote: evidenceNote.trim() || undefined,
    });
    setBusyMilestone(false);
    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }
    const stageName = activeMilestone.stage;
    setActiveMilestone(null);
    setEvidenceUrl("");
    setEvidenceNote("");
    setNotice({
      kind: "success",
      text: `Progres milestone ${stageName} berhasil dilaporkan ke pembeli.`,
    });
    window.dispatchEvent(new Event("rn-notif-refresh"));
    router.refresh();
  }

  async function handleResetMilestone() {
    if (!activeMilestone) return;
    setBusyMilestone(true);
    setNotice(null);
    const res = await resetUmkmMilestoneAction(activeMilestone.id);
    setBusyMilestone(false);
    if (!res.success) {
      setNotice({ kind: "error", text: res.error });
      return;
    }
    const stageName = activeMilestone.stage;
    setActiveMilestone(null);
    setEvidenceUrl("");
    setEvidenceNote("");
    setNotice({
      kind: "success",
      text: `Progres milestone ${stageName} berhasil dibatalkan dan dikembalikan ke PENDING.`,
    });
    window.dispatchEvent(new Event("rn-notif-refresh"));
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
            Pencairan escrow tahap 1 dan tahap 2 sesuai termin RFQ setelah
            dipotong komisi platform dicatat ke rekening ini.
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
              <Fragment key="bank-edit-actions">
                <Button
                  key="btn-save-bank"
                  type="submit"
                  size="sm"
                  disabled={savingBank}
                  className="flex-1 h-9 rounded-[4px] text-xs font-semibold"
                >
                  {savingBank ? "Menyimpan..." : "Simpan Rekening"}
                </Button>
                {payoutAccount && (
                  <Button
                    key="btn-cancel-bank"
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
              </Fragment>
            ) : (
              <Button
                key="btn-edit-bank"
                type="button"
                variant="secondary"
                size="sm"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setNotice(null);
                  setIsEditingBank(true);
                }}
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
                {[
                  "MATERIAL_READY",
                  "IN_PRODUCTION",
                  "READY_TO_SHIP",
                  "REWORK",
                ].includes(order.status) && (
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
                    {order.status === "REWORK"
                      ? "Tandai Perbaikan / Rework Sudah Dikirim"
                      : "Tandai Sudah Dikirim"}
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
              {(() => {
                const matMs = order.milestones.find(
                  (m) => m.stage === "BAHAN_TIBA"
                );
                const isStage1Released =
                  order.escrowStatus === "PARTIALLY_RELEASED" ||
                  order.escrowStatus === "RELEASED" ||
                  matMs?.status === "RELEASED";
                return order.milestones.map((milestone, mIdx) => {
                  const isLockedByStage1 =
                    !isStage1Released &&
                    [
                      "START_CUTTING",
                      "START_SEWING",
                      "QC_INTERNAL",
                      "SIAP_KIRIM",
                    ].includes(milestone.stage);
                  const isShippingStage =
                    milestone.stage === "SIAP_KIRIM" ||
                    milestone.stage === "KIRIM_PERBAIKAN";
                  const isShippedOrder =
                    milestone.stage === "SIAP_KIRIM" &&
                    [
                      "SHIPPED",
                      "RECEIVED",
                      "QC_FAILED",
                      "QC_PASSED",
                      "QC_PASSED_WITH_NOTES",
                      "REWORK",
                      "COMPLETED",
                    ].includes(order.status) &&
                    Boolean(milestone.evidenceNote || milestone.completedAt);
                  const isReworkShipped =
                    milestone.stage === "KIRIM_PERBAIKAN" &&
                    milestone.status === "QC" &&
                    Boolean(milestone.evidenceNote?.includes("Sudah terkirim"));

                  const isGreen =
                    milestone.status === "RELEASED" ||
                    isShippedOrder ||
                    isReworkShipped ||
                    (milestone.status === "QC" && !isShippingStage);
                  const isYellowReady =
                    milestone.status === "QC" &&
                    isShippingStage &&
                    !isShippedOrder &&
                    !isReworkShipped;
                  const isBlueActive =
                    milestone.status === "IN_PRODUCTION" &&
                    !isGreen &&
                    !isYellowReady;

                  const badgeLabel =
                    milestone.status === "RELEASED"
                      ? "RELEASED"
                      : isShippedOrder || isReworkShipped
                        ? "COMPLETE"
                        : isYellowReady
                          ? "READY"
                          : milestone.status === "QC"
                            ? "COMPLETE"
                            : milestone.status;

                  return (
                    <div
                      key={milestone.id}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs ${
                        isGreen
                          ? "bg-[#F0FDF4]"
                          : isYellowReady
                            ? "bg-[#FFFBEB]"
                            : isBlueActive
                              ? "bg-[#EFF4FE]/60"
                              : "bg-white"
                      }`}
                    >
                      <div className="space-y-1">
                        <p
                          className={`font-semibold ${
                            isGreen
                              ? "text-[#15803D]"
                              : isYellowReady
                                ? "text-[#92400E]"
                                : isBlueActive
                                  ? "text-[#1E40AF]"
                                  : "text-[#0E1422]"
                          }`}
                        >
                          {mIdx + 1}. {milestone.stage}
                        </p>
                        {milestone.evidenceNote && (
                          <p className="text-[#374151] font-medium">
                            {milestone.evidenceNote}
                          </p>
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
                        <span
                          className={`rounded-[2px] px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            isGreen
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : isYellowReady
                                ? "bg-[#FEF3C7] text-[#92400E]"
                                : isBlueActive
                                  ? "bg-[#DBEAFE] text-[#1D4ED8]"
                                  : "bg-[#F1F3F5] text-[#5B6475]"
                          }`}
                        >
                          {badgeLabel}
                        </span>
                        {order.escrowStatus !== "AWAITING_FUNDING" &&
                          milestone.status !== "RELEASED" &&
                          (milestone.stage === "RETUR_DARI_INDUSTRI" ||
                          milestone.stage === "RETUR_PERBAIKAN" ? (
                            <span className="text-[11px] text-[#5B6475] italic">
                              Diperbarui oleh Industri
                            </span>
                          ) : isLockedByStage1 ? (
                            <span className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FEF3C7] rounded-[2px] px-2 py-0.5">
                              Menunggu rilis dana tahap 1
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setActiveMilestone({
                                  id: milestone.id,
                                  stage: milestone.stage,
                                  orderNumber: order.orderNumber,
                                  status: milestone.status,
                                });
                                setMilestoneStatusChoice(
                                  milestone.stage === "BAHAN_TIBA"
                                    ? milestone.status === "IN_PRODUCTION"
                                      ? "IN_PRODUCTION"
                                      : "QC"
                                    : milestone.status === "QC"
                                      ? "QC"
                                      : "IN_PRODUCTION"
                                );
                                setEvidenceUrl(milestone.evidenceUrl ?? "");
                                setEvidenceNote(milestone.evidenceNote ?? "");
                              }}
                              className="rounded-[4px] text-xs"
                            >
                              Laporkan Progres
                            </Button>
                          ))}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {(order.status === "COMPLETED" ||
              (order.reviews?.length ?? 0) > 0) && (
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
            <form
              onSubmit={handleSubmitMilestone}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-[#0E1422] mb-1.5">
                  Status Progres *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMilestoneStatusChoice("IN_PRODUCTION")}
                    className={`rounded-[4px] border px-3 py-2 text-xs font-semibold transition-colors ${
                      milestoneStatusChoice === "IN_PRODUCTION"
                        ? "border-[#2862E0] bg-[#EFF4FE] text-[#1D4ED8]"
                        : "border-[#E5E7EB] bg-white text-[#5B6475]"
                    }`}
                  >
                    IN_PRODUCTION
                    <span className="block font-normal text-[10px] mt-0.5">
                      Masih dikerjakan
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMilestoneStatusChoice("QC")}
                    className={`rounded-[4px] border px-3 py-2 text-xs font-semibold transition-colors ${
                      milestoneStatusChoice === "QC"
                        ? activeMilestone.stage === "SIAP_KIRIM" ||
                          activeMilestone.stage === "KIRIM_PERBAIKAN"
                          ? "border-[#D97706] bg-[#FFFBEB] text-[#92400E]"
                          : "border-[#15803D] bg-[#F0FDF4] text-[#15803D]"
                        : "border-[#E5E7EB] bg-white text-[#5B6475]"
                    }`}
                  >
                    {activeMilestone.stage === "SIAP_KIRIM" ||
                    activeMilestone.stage === "KIRIM_PERBAIKAN"
                      ? "READY"
                      : "COMPLETE"}
                    <span className="block font-normal text-[10px] mt-0.5">
                      {activeMilestone.stage === "SIAP_KIRIM" ||
                      activeMilestone.stage === "KIRIM_PERBAIKAN"
                        ? "Siap dikirim"
                        : "Tahap selesai"}
                    </span>
                  </button>
                </div>
              </div>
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                <div>
                  {activeMilestone.status !== "PENDING" &&
                    activeMilestone.status !== "RELEASED" && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busyMilestone}
                        onClick={handleResetMilestone}
                        className="rounded-[4px] text-xs font-semibold text-[#B91C1C] border-[#DC2626]/30 hover:bg-[#FEF2F2]"
                      >
                        Batalkan Progres
                      </Button>
                    )}
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busyMilestone}
                    onClick={() => setActiveMilestone(null)}
                    className="rounded-[4px] text-xs"
                  >
                    Tutup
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
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
