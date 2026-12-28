"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import {
  cancelOrderAction,
  confirmOrderReceiptAction,
  requestOrderReworkAction,
  saveQcAction,
} from "@/modules/orders/actions";
import {
  fundEscrowAction,
  releaseStageOneAction,
} from "@/modules/escrow/actions";
import { openDisputeAction } from "@/modules/escrow/dispute-actions";
import {
  acceptPartialLotAction,
  activateBackupLotAction,
  cancelFailedLotAction,
} from "@/modules/orders/lot-qc-actions";
import { calculateCancellationSettlement } from "@/modules/orders/cancellation-rules";
import {
  QC_DEFECT_TYPES,
  type QcDefectType,
  type QcResult,
} from "@/modules/orders/qc-rules";
import {
  OrderReviewPanel,
  type SerializedReview,
} from "@/components/domain/OrderReviewPanel";

interface OrderQcClientProps {
  order: {
    id: string;
    orderNumber: string;
    rfqId: string;
    rfqNumber: string;
    title: string;
    supplierName: string;
    status: string;
    escrowStatus: string;
    totalAmount: string;
    escrowBalance: string;
    targetDeliveryAt: string;
    receivedAt: string | null;
    reworkDueAt: string | null;
    onTimeDelivery: boolean | null;
    rejectRate: number | null;
    milestones: Array<{
      id: string;
      stage: string;
      status: string;
      evidenceUrl: string | null;
      completedAt: string | null;
    }>;
    qcRecords: Array<{
      id: string;
      result: QcResult;
      isReinspection: boolean;
      note: string | null;
      acceptedBySize: Record<string, number>;
      rejectedBySize: Record<string, number>;
      evidenceUrls: string[];
      createdAt: string;
      defects: Array<{ size: string; type: QcDefectType; quantity: number }>;
    }>;
    sizeNames: string[];
    orderedBySize?: Record<string, number>;
    groupOrders: Array<{
      id: string;
      orderNumber: string;
      lotName: string;
      supplierName: string;
      status: string;
      escrowStatus: string;
      balance: string;
      qcResult: string | null;
    }>;
    isLot: boolean;
    backupLots: Array<{
      id: string;
      supplierName: string;
      totalAmount: string;
    }>;
    activeDisputeId: string | null;
    cancellationFeePercent: number;
    commissionPercent: number;
    reviews?: SerializedReview[];
  };
}

const defectLabels: Record<QcDefectType, string> = {
  SEWING: "Jahitan",
  SIZE: "Ukuran",
  FABRIC_STAIN: "Noda / kain",
  DECORATION: "Dekorasi",
  LABEL_PACKING: "Label / packing",
  LOT_VARIATION: "Variasi antar-lot",
};

const emptyCounts = (sizes: string[]) =>
  Object.fromEntries(sizes.map((size) => [size, ""])) as Record<
    string,
    string
  >;

const sanitizeIntString = (raw: string) => {
  const digitsOnly = raw.replace(/\D+/g, "");
  if (!digitsOnly) return "";
  return digitsOnly.replace(/^0+(?=\d)/, "");
};

const toNumberMap = (map: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(map).map(([k, v]) => [k, v === "" ? 0 : Number(v)])
  ) as Record<string, number>;

const formatMoney = (value: string | number) =>
  Number(value).toLocaleString("id-ID");

export function OrderQcClient({ order }: OrderQcClientProps) {
  const router = useRouter();
  const sizes = order.sizeNames.length
    ? order.sizeNames
    : ["S", "M", "L", "XL"];
  const [result, setResult] = useState<QcResult>("PASSED");
  const orderedMap = order.orderedBySize ?? {};
  const [acceptedBySize, setAcceptedBySize] = useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        sizes.map((size) => [
          size,
          orderedMap[size] !== undefined ? String(orderedMap[size]) : "",
        ])
      )
  );
  const [rejectedBySize, setRejectedBySize] = useState(() =>
    emptyCounts(sizes)
  );
  const [defects, setDefects] = useState<
    Array<{ size: string; type: QcDefectType; quantity: number }>
  >([]);
  const [note, setNote] = useState("");
  const [reworkDueAt, setReworkDueAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [releaseNotice, setReleaseNotice] = useState<string | null>(null);
  const [backupId, setBackupId] = useState("");
  const [showFundModal, setShowFundModal] = useState(false);
  const [showStage1Modal, setShowStage1Modal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const isBeforeMaterial =
    order.status === "AWAITING_FUNDING" || order.status === "CONFIRMED";

  const stage1Gross = Math.floor((Number(order.totalAmount) * 30) / 100);
  const stage1Commission = Math.floor(
    (stage1Gross * order.commissionPercent) / 100
  );
  const stage1Payout = stage1Gross - stage1Commission;
  const stage1Remaining = Number(order.totalAmount) - stage1Gross;

  async function handleFundEscrow() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const response = await fundEscrowAction(order.id);
    setBusy(false);
    setShowFundModal(false);
    if (!response.success) {
      setError(response.error ?? "Gagal mendanai escrow.");
      return;
    }
    setMessage(
      `Pendanaan escrow penuh Rp${formatMoney(order.totalAmount)} berhasil! Saldo tertahan dan siap masuk tahap bahan tiba.`
    );
    router.refresh();
  }

  async function handleReleaseStageOne() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const response = await releaseStageOneAction(order.id);
    setBusy(false);
    setShowStage1Modal(false);
    if (!response.success) {
      setError(response.error ?? "Gagal merilis dana tahap 1.");
      return;
    }
    setReleaseNotice(
      `Dana tahap 1 (30%) Rp${formatMoney(response.grossAmount)} dirilis: komisi platform Rp${formatMoney(response.commission)}, diterima bersih UMKM Rp${formatMoney(response.payout)}. Sisa escrow Rp${formatMoney(response.remainingBalance)}.`
    );
    setMessage(
      "Bahan baku telah dikonfirmasi tiba. UMKM dapat melanjutkan produksi."
    );
    router.refresh();
  }

  async function submitQc(formData: FormData) {
    setError(null);
    setMessage(null);
    const acceptedNums = toNumberMap(acceptedBySize);
    const rejectedNums = toNumberMap(rejectedBySize);

    // Validasi agar jumlah diterima + reject tidak melebihi jumlah dipesan
    for (const size of sizes) {
      const maxQty = orderedMap[size];
      if (maxQty !== undefined) {
        const total = (acceptedNums[size] ?? 0) + (rejectedNums[size] ?? 0);
        if (total > maxQty) {
          setError(
            `Ukuran ${size}: jumlah diterima + reject (${total} pcs) melebihi jumlah dipesan (${maxQty} pcs).`
          );
          return;
        }
      }
    }

    setBusy(true);
    formData.set(
      "qc",
      JSON.stringify({
        result,
        acceptedBySize: acceptedNums,
        rejectedBySize: rejectedNums,
        defects: defects.filter((defect) => defect.quantity > 0),
        note,
      })
    );
    formData.set("orderId", order.id);
    const response = await saveQcAction(formData);
    setBusy(false);
    if (!response.success) {
      setError(response.error ?? "Gagal menyimpan QC.");
      return;
    }
    if (response.release) {
      setReleaseNotice(
        `Dana tahap 2 Rp${formatMoney(response.release.grossAmount)} dirilis; komisi Rp${formatMoney(response.release.commission)}.`
      );
    }
    setMessage(
      [
        response.result === "FAILED"
          ? "QC gagal tersimpan. Dana tahap 2 tetap ditahan; ajukan rework dengan tenggat yang disepakati."
          : "Hasil QC tersimpan.",
        response.warning,
      ]
        .filter(Boolean)
        .join(" ")
    );
    router.refresh();
  }

  async function confirmReceipt() {
    setBusy(true);
    const response = await confirmOrderReceiptAction(order.id);
    setBusy(false);
    if (!response.success)
      setError(response.error ?? "Gagal mengonfirmasi penerimaan.");
    else {
      setMessage(
        "Penerimaan barang tercatat. Silakan isi hasil pemeriksaan QC."
      );
      router.refresh();
    }
  }

  async function requestRework() {
    setBusy(true);
    const response = await requestOrderReworkAction({
      orderId: order.id,
      dueAt: new Date(reworkDueAt).toISOString(),
    });
    setBusy(false);
    if (!response.success) setError(response.error ?? "Gagal meminta rework.");
    else {
      setMessage("Permintaan rework dan tenggatnya berhasil dicatat.");
      router.refresh();
    }
  }

  async function cancelBeforeMaterial() {
    setBusy(true);
    const response = await cancelOrderAction(order.id);
    setBusy(false);
    setShowCancelModal(false);
    if (!response.success)
      setError(response.error ?? "Gagal membatalkan order.");
    else {
      setMessage(
        [
          `Order dibatalkan. Refund Rp${formatMoney(response.settlement.refundAmount)}; biaya administrasi Rp${formatMoney(response.settlement.administrationFee)}.`,
          response.warning,
        ]
          .filter(Boolean)
          .join(" ")
      );
      router.refresh();
    }
  }

  async function openCancellationDispute(formData: FormData) {
    formData.set("orderId", order.id);
    formData.set("reason", "CANCELLATION");
    formData.set("demand", "COMPENSATION");
    const response = await openDisputeAction(formData);
    if (!response.success)
      setError(response.error ?? "Gagal mengajukan pembatalan.");
    else {
      setMessage(
        "Permintaan pembatalan dikirim sebagai sengketa untuk ditinjau admin."
      );
      router.refresh();
    }
  }

  async function handleLotDecision(decision: "cancel" | "partial" | "backup") {
    setBusy(true);
    setError(null);
    let successMessage: string;
    if (decision === "cancel") {
      const response = await cancelFailedLotAction(order.id);
      if (!response.success) {
        setBusy(false);
        setError(response.error ?? "Gagal membatalkan lot.");
        return;
      }
      successMessage = `Lot dibatalkan; saldo yang tersisa direfund Rp${formatMoney(response.refundAmount)}.`;
    } else if (decision === "partial") {
      const response = await acceptPartialLotAction(order.id);
      if (!response.success) {
        setBusy(false);
        setError(response.error ?? "Gagal menerima jumlah parsial.");
        return;
      }
      successMessage = `Jumlah parsial diterima; pencairan bersih Rp${formatMoney(response.payout)} dan saldo reject direfund Rp${formatMoney(response.refundAmount)}.`;
    } else {
      if (!backupId) {
        setBusy(false);
        setError("Pilih pemasok cadangan terlebih dahulu.");
        return;
      }
      const response = await activateBackupLotAction(order.id, backupId);
      if (!response.success) {
        setBusy(false);
        setError(response.error ?? "Gagal mengaktifkan cadangan.");
        return;
      }
      successMessage = `Pemasok cadangan diaktifkan. Order pengganti ${response.replacementOrderId} menunggu pendanaan.`;
    }
    setBusy(false);
    setMessage(successMessage);
    router.refresh();
  }

  const cancellationPreview = (() => {
    const amount = Number(order.totalAmount);
    const balance = Number(order.escrowBalance);
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(balance))
      return null;
    if (isBeforeMaterial) {
      return calculateCancellationSettlement({
        scenario: "BUYER_BEFORE_MATERIAL",
        orderAmount: amount,
        escrowBalance: balance,
        cancellationFeePercent: order.cancellationFeePercent,
      });
    }
    return null;
  })();

  return (
    <main className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      <div className="p-6 sm:p-8">
        <PageHeader
          title={order.orderNumber}
          category={`${order.rfqNumber} · Order dan QC`}
          description={`${order.title} · ${order.supplierName}`}
          actions={
            <Button variant="secondary" size="sm" asChild>
              <Link
                href={`/industri/sengketa?orderId=${order.id}`}
                className="rounded-[4px] text-xs font-semibold text-[#B91C1C] border-[#DC2626]/30 hover:bg-[#FEF2F2]"
              >
                Buka Sengketa
              </Link>
            </Button>
          }
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusBadge status={order.status} />
          <StatusBadge status={order.escrowStatus} />
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="w-full bg-[#F0FDF4] px-6 py-3.5 text-sm font-medium text-[#15803D]"
        >
          {message}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="w-full bg-[#FEF2F2] px-6 py-3.5 text-sm font-medium text-[#B91C1C]"
        >
          {error}
        </div>
      )}
      {releaseNotice && (
        <div className="w-full bg-[#EFF4FE] px-6 py-3.5 text-sm font-medium text-[#1E40AF]">
          {releaseNotice}
        </div>
      )}

      {/* Aksi Pendanaan Escrow 100% (T14) */}
      {order.escrowStatus === "AWAITING_FUNDING" && (
        <section className="bg-[#FFFBEB] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#92400E]">
              Menunggu Pendanaan Escrow (100%)
            </h2>
            <p className="text-xs text-[#B45309]">
              Danai penuh{" "}
              <strong className="font-mono">
                Rp{formatMoney(order.totalAmount)}
              </strong>{" "}
              ke rekening escrow simulasi agar mitra UMKM dapat memulai
              pengadaan bahan.
            </p>
          </div>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => setShowFundModal(true)}
            className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white shrink-0"
          >
            Danai Escrow Rp{formatMoney(order.totalAmount)}
          </Button>
        </section>
      )}

      {/* Aksi Rilis Tahap 1 — 30% saat Bahan Tiba (T14) */}
      {order.escrowStatus === "FUNDED" && order.status === "CONFIRMED" && (
        <section className="bg-[#EFF4FE] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#1E40AF]">
              Tahap 1 (30%) — Konfirmasi Bahan Tiba
            </h2>
            <p className="text-xs text-[#1E40AF]/90">
              Rilis kotor{" "}
              <strong className="font-mono">
                Rp{formatMoney(stage1Gross)}
              </strong>{" "}
              · Komisi {order.commissionPercent}%{" "}
              <strong className="font-mono">
                Rp{formatMoney(stage1Commission)}
              </strong>{" "}
              · Diterima UMKM{" "}
              <strong className="font-mono">
                Rp{formatMoney(stage1Payout)}
              </strong>{" "}
              · Sisa escrow{" "}
              <strong className="font-mono">
                Rp{formatMoney(stage1Remaining)}
              </strong>
            </p>
          </div>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => setShowStage1Modal(true)}
            className="rounded-[4px] bg-[#15803D] hover:bg-[#166534] text-xs font-semibold text-white shrink-0"
          >
            Konfirmasi Bahan Tiba &amp; Rilis 30%
          </Button>
        </section>
      )}

      {/* Modal Konfirmasi Pendanaan Escrow */}
      {showFundModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h3 className="font-heading text-base font-semibold text-[#0E1422]">
              Konfirmasi Pendanaan Escrow (Simulasi)
            </h3>
            <p className="text-xs text-[#5B6475] leading-relaxed">
              Dana sebesar{" "}
              <strong className="font-mono text-[#0E1422]">
                Rp{formatMoney(order.totalAmount)}
              </strong>{" "}
              akan dicatat masuk (`FUND_IN`) dan ditahan (`HOLD`) pada ledger
              escrow internal untuk order <strong>{order.orderNumber}</strong>.
            </p>
            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setShowFundModal(false)}
                className="rounded-[4px] text-xs"
              >
                Batal
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={handleFundEscrow}
                className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white"
              >
                {busy ? "Memproses..." : "Ya, Danai Sekarang"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Rilis Tahap 1 (30%) */}
      {showStage1Modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <h3 className="font-heading text-base font-semibold text-[#0E1422]">
              Konfirmasi Bahan Tiba &amp; Rilis 30%
            </h3>
            <div className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#5B6475]">Pencairan tahap 1 (30%):</span>
                <span className="font-mono font-semibold text-[#0E1422]">
                  Rp{formatMoney(stage1Gross)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6475]">
                  Komisi platform ({order.commissionPercent}%):
                </span>
                <span className="font-mono text-[#B91C1C]">
                  - Rp{formatMoney(stage1Commission)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E5E7EB] pt-1.5">
                <span className="font-semibold text-[#0E1422]">
                  Diterima bersih UMKM:
                </span>
                <span className="font-mono font-bold text-[#15803D]">
                  Rp{formatMoney(stage1Payout)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6475]">Sisa escrow (tahap 2):</span>
                <span className="font-mono font-semibold text-[#0E1422]">
                  Rp{formatMoney(stage1Remaining)}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setShowStage1Modal(false)}
                className="rounded-[4px] text-xs"
              >
                Batal
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={handleReleaseStageOne}
                className="rounded-[4px] bg-[#15803D] hover:bg-[#166534] text-xs font-semibold text-white"
              >
                {busy ? "Merilis..." : "Ya, Rilis Tahap 1"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <section className="grid gap-6 p-6 lg:grid-cols-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0E1422]">
            Ringkasan order
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-[#5B6475]">Nilai kontrak</dt>
            <dd className="text-right">Rp{formatMoney(order.totalAmount)}</dd>
            <dt className="text-[#5B6475]">Saldo escrow tertahan</dt>
            <dd className="text-right">Rp{formatMoney(order.escrowBalance)}</dd>
            <dt className="text-[#5B6475]">Target kirim</dt>
            <dd className="text-right">
              {new Date(order.targetDeliveryAt).toLocaleDateString("id-ID")}
            </dd>
            <dt className="text-[#5B6475]">Ketepatan waktu</dt>
            <dd className="text-right">
              {order.onTimeDelivery === null
                ? "Belum tercatat"
                : order.onTimeDelivery
                  ? "Tepat waktu"
                  : "Terlambat"}
            </dd>
            <dt className="text-[#5B6475]">Reject rate terakhir</dt>
            <dd className="text-right">
              {order.rejectRate === null
                ? "Belum tercatat"
                : `${(order.rejectRate * 100).toFixed(2)}%`}
            </dd>
          </dl>
          <ol className="mt-5 space-y-2.5">
            {order.milestones.map((milestone, idx) => {
              const isReleased = milestone.status === "RELEASED";
              const isActive = milestone.status === "IN_PRODUCTION";
              return (
                <li
                  key={milestone.id}
                  className={`rounded-[4px] border px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 ${
                    isReleased
                      ? "border-[#15803D]/30 bg-[#F0FDF4]"
                      : isActive
                        ? "border-[#2862E0]/30 bg-[#EFF4FE]"
                        : "border-[#E5E7EB] bg-[#FAFBFC]"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div
                      className={`font-semibold ${
                        isReleased
                          ? "text-[#15803D]"
                          : isActive
                            ? "text-[#1E40AF]"
                            : "text-[#0E1422]"
                      }`}
                    >
                      {idx + 1}. {milestone.stage}
                    </div>
                    <div className="text-[11px] text-[#5B6475]">
                      {milestone.completedAt
                        ? `Diperbarui ${new Date(milestone.completedAt).toLocaleDateString("id-ID")}`
                        : "Menunggu progres"}
                    </div>
                    {milestone.evidenceUrl && (
                      <a
                        href={milestone.evidenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#2862E0] underline inline-block"
                      >
                        Bukti milestone →
                      </a>
                    )}
                  </div>
                  <StatusBadge status={milestone.status} />
                </li>
              );
            })}
          </ol>
          {order.status === "SHIPPED" && (
            <Button
              className="mt-4"
              size="sm"
              disabled={busy}
              onClick={confirmReceipt}
            >
              Konfirmasi barang diterima
            </Button>
          )}
        </div>

        <div className="border border-[#E5E7EB] p-4 rounded-[4px]">
          <h2 className="text-sm font-semibold text-[#0E1422]">
            Penerimaan dan QC
          </h2>
          {["AWAITING_FUNDING", "CONFIRMED", "MATERIAL_READY", "IN_PRODUCTION", "READY_TO_SHIP"].includes(
            order.status
          ) && (
            <div className="mt-3 rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-3.5 text-xs text-[#5B6475] space-y-1">
              <p className="font-medium text-[#0E1422]">
                Formulir QC belum aktif pada tahap ini.
              </p>
              <p>
                Tunggu hingga mitra UMKM menandai pesanan{" "}
                <strong>Sudah Dikirim (SHIPPED)</strong> di halaman{" "}
                <em>Order &amp; Dana Escrow</em> UMKM, lalu klik{" "}
                <strong>Konfirmasi barang diterima</strong> untuk memulai QC &amp;
                rilis dana tahap 2 (70%).
              </p>
            </div>
          )}
          {order.status === "SHIPPED" && (
            <div className="mt-3 rounded-[4px] border border-[#2862E0]/25 bg-[#EFF4FE] p-3.5 text-xs text-[#1E40AF] space-y-2">
              <p className="font-medium">
                Mitra UMKM telah menandai pesanan sudah dikirim.
              </p>
              <Button size="sm" disabled={busy} onClick={confirmReceipt}>
                Konfirmasi barang diterima
              </Button>
            </div>
          )}
          {order.status === "REWORK" && (
            <div className="mt-3 border-l-2 border-[#B45309] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
              Perlu rework. Dana tahap 2 tetap ditahan sampai QC ulang lolos
              atau sengketa diputus.
              {order.reworkDueAt && (
                <p className="mt-1">
                  Tenggat: {new Date(order.reworkDueAt).toLocaleString("id-ID")}
                </p>
              )}
            </div>
          )}
          {order.status === "QC_FAILED" && (
            <div className="mt-3 space-y-2 border-l-2 border-[#B91C1C] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              <p>Hasil gagal tersimpan. Dana tahap 2 tetap ditahan.</p>
              <label className="block">
                Tenggat rework yang disepakati
                <input
                  type="datetime-local"
                  value={reworkDueAt}
                  onChange={(event) => setReworkDueAt(event.target.value)}
                  className="mt-1 block border border-[#D1D5DB] px-2 py-1 text-[#0E1422]"
                />
              </label>
              <Button
                size="sm"
                disabled={busy || !reworkDueAt}
                onClick={requestRework}
              >
                Minta perbaikan
              </Button>
            </div>
          )}
          {(order.status === "RECEIVED" || order.status === "REWORK") && (
            <form action={submitQc} className="mt-4 space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-left text-[#5B6475]">
                      <th className="py-2 pr-2">Ukuran</th>
                      <th className="py-2 px-2">Dipesan</th>
                      <th className="py-2 px-2">Diterima</th>
                      <th className="py-2 pl-2">Reject</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sizes.map((size) => {
                      const orderedQty = orderedMap[size];
                      const acc = Number(acceptedBySize[size] || 0);
                      const rej = Number(rejectedBySize[size] || 0);
                      const isOver =
                        orderedQty !== undefined && acc + rej > orderedQty;
                      return (
                        <tr
                          key={size}
                          className={`border-b border-[#F1F3F5] ${
                            isOver ? "bg-[#FEF2F2]" : ""
                          }`}
                        >
                          <th className="py-2 pr-2 text-left font-medium">
                            {size}
                          </th>
                          <td className="px-2 py-2 font-mono text-[#5B6475]">
                            {orderedQty !== undefined ? `${orderedQty} pcs` : "-"}
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              value={acceptedBySize[size] ?? ""}
                              onChange={(event) =>
                                setAcceptedBySize({
                                  ...acceptedBySize,
                                  [size]: sanitizeIntString(event.target.value),
                                })
                              }
                              className="w-20 h-8 rounded-[4px] border border-[#D1D5DB] px-2 font-mono text-xs bg-white"
                            />
                          </td>
                          <td className="py-2 pl-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              value={rejectedBySize[size] ?? ""}
                              onChange={(event) =>
                                setRejectedBySize({
                                  ...rejectedBySize,
                                  [size]: sanitizeIntString(event.target.value),
                                })
                              }
                              className="w-20 h-8 rounded-[4px] border border-[#D1D5DB] px-2 font-mono text-xs bg-white"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-xs font-medium text-[#374151]">
                  Rincian cacat
                </legend>
                {defects.map((defect, index) => (
                  <div key={index} className="flex flex-wrap gap-2">
                    <select
                      value={defect.size}
                      onChange={(event) =>
                        setDefects(
                          defects.map((entry, row) =>
                            row === index
                              ? { ...entry, size: event.target.value }
                              : entry
                          )
                        )
                      }
                      className="border border-[#D1D5DB] px-2 py-1 text-xs"
                    >
                      {sizes.map((size) => (
                        <option key={size}>{size}</option>
                      ))}
                    </select>
                    <select
                      value={defect.type}
                      onChange={(event) =>
                        setDefects(
                          defects.map((entry, row) =>
                            row === index
                              ? {
                                  ...entry,
                                  type: event.target.value as QcDefectType,
                                }
                              : entry
                          )
                        )
                      }
                      className="border border-[#D1D5DB] px-2 py-1 text-xs"
                    >
                      {QC_DEFECT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {defectLabels[type]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={defect.quantity}
                      onChange={(event) =>
                        setDefects(
                          defects.map((entry, row) =>
                            row === index
                              ? {
                                  ...entry,
                                  quantity: Number(event.target.value),
                                }
                              : entry
                          )
                        )
                      }
                      className="w-20 border border-[#D1D5DB] px-2 py-1 text-xs"
                      aria-label="Jumlah cacat"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-8 rounded-[4px] text-xs text-[#B91C1C] border-[#DC2626]/30 hover:bg-[#FEF2F2]"
                      onClick={() =>
                        setDefects(defects.filter((_, row) => row !== index))
                      }
                    >
                      Hapus
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="rounded-[4px] text-xs font-semibold text-[#2862E0] border-[#2862E0]/30 hover:bg-[#EFF4FE]"
                  onClick={() =>
                    setDefects([
                      ...defects,
                      { size: sizes[0], type: "SEWING", quantity: 1 },
                    ])
                  }
                >
                  + Tambah rincian cacat
                </Button>
              </fieldset>
              <label className="block text-xs font-medium text-[#374151]">
                Hasil pemeriksaan
                <select
                  value={result}
                  onChange={(event) =>
                    setResult(event.target.value as QcResult)
                  }
                  className="mt-1 block w-full border border-[#D1D5DB] px-3 py-2 text-sm"
                >
                  <option value="PASSED">Lolos</option>
                  <option value="PASSED_WITH_NOTES">
                    Lolos dengan catatan
                  </option>
                  <option value="FAILED">Gagal</option>
                </select>
              </label>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={4000}
                rows={3}
                placeholder="Catatan QC"
                className="block w-full border border-[#D1D5DB] px-3 py-2 text-sm"
              />
              <label className="block text-xs font-medium text-[#374151]">
                Foto bukti
                <input
                  type="file"
                  name="evidence"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="mt-1 block w-full text-xs"
                />
              </label>
              <Button type="submit" size="sm" disabled={busy}>
                Simpan hasil QC
              </Button>
            </form>
          )}
          {order.qcRecords.map((record) => {
            const recordSizes = Array.from(
              new Set([
                ...Object.keys(record.acceptedBySize ?? {}),
                ...Object.keys(record.rejectedBySize ?? {}),
              ])
            ).sort((a, b) => {
              const orderMapIdx = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
              const ia = orderMapIdx.indexOf(a);
              const ib = orderMapIdx.indexOf(b);
              if (ia !== -1 && ib !== -1) return ia - ib;
              return a.localeCompare(b);
            });
            const totalAcc = recordSizes.reduce(
              (sum, s) => sum + Number(record.acceptedBySize?.[s] ?? 0),
              0
            );
            const totalRej = recordSizes.reduce(
              (sum, s) => sum + Number(record.rejectedBySize?.[s] ?? 0),
              0
            );

            return (
              <article
                key={record.id}
                className="mt-4 rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-3.5 text-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#0E1422]">
                      {record.isReinspection ? "QC Ulang" : "Pemeriksaan QC"}
                    </span>
                    <StatusBadge
                      status={
                        record.result === "PASSED"
                          ? "SUCCESS"
                          : record.result === "FAILED"
                            ? "REJECTED"
                            : "WARNING"
                      }
                    >
                      {record.result}
                    </StatusBadge>
                  </div>
                  <span className="font-mono text-[11px] text-[#5B6475]">
                    {new Date(record.createdAt).toLocaleString("id-ID")}
                  </span>
                </div>

                {record.note && (
                  <p className="text-[#0E1422] leading-relaxed">
                    <strong className="font-semibold text-[#5B6475]">
                      Catatan:
                    </strong>{" "}
                    {record.note}
                  </p>
                )}

                {recordSizes.length > 0 && (
                  <div className="overflow-x-auto rounded-[4px] border border-[#E5E7EB] bg-white">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] bg-[#FAFBFC] text-[#5B6475]">
                          <th className="py-1.5 px-3 text-left font-medium">
                            Ukuran
                          </th>
                          <th className="py-1.5 px-3 text-right font-medium">
                            Diterima
                          </th>
                          <th className="py-1.5 px-3 text-right font-medium">
                            Reject
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F3F5]">
                        {recordSizes.map((size) => {
                          const acc = Number(record.acceptedBySize?.[size] ?? 0);
                          const rej = Number(record.rejectedBySize?.[size] ?? 0);
                          return (
                            <tr key={size}>
                              <td className="py-1.5 px-3 font-mono font-semibold text-[#0E1422]">
                                {size}
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono text-[#15803D]">
                                {acc} pcs
                              </td>
                              <td
                                className={`py-1.5 px-3 text-right font-mono ${
                                  rej > 0
                                    ? "font-semibold text-[#B91C1C]"
                                    : "text-[#5B6475]"
                                }`}
                              >
                                {rej} pcs
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="border-t border-[#E5E7EB] bg-[#FAFBFC] font-semibold">
                          <td className="py-1.5 px-3 text-[#0E1422]">Total</td>
                          <td className="py-1.5 px-3 text-right font-mono text-[#15803D]">
                            {totalAcc} pcs
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono text-[#0E1422]">
                            {totalRej} pcs
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {record.defects.length > 0 && (
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5B6475] block">
                      Rincian Cacat
                    </span>
                    <ul className="space-y-1">
                      {record.defects.map((defect, index) => (
                        <li
                          key={`${record.id}-${index}`}
                          className="flex items-center justify-between rounded-[2px] bg-[#FEF2F2] px-2.5 py-1 text-[#991B1B]"
                        >
                          <span>
                            {defectLabels[defect.type]} · Ukuran {defect.size}
                          </span>
                          <span className="font-mono font-semibold">
                            {defect.quantity} pcs
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {record.evidenceUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {record.evidenceUrls.map((url) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-[4px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#2862E0] hover:bg-[#EFF4FE]"
                      >
                        Lihat Foto Bukti →
                      </a>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {order.isLot && order.groupOrders.length > 0 && (
        <section className="p-6">
          <h2 className="text-sm font-semibold text-[#0E1422]">
            Order induk dan independensi lot
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#5B6475]">
                  <th className="py-2">Lot</th>
                  <th>Pemasok</th>
                  <th>Status order</th>
                  <th>Status dana</th>
                  <th>QC</th>
                </tr>
              </thead>
              <tbody>
                {order.groupOrders.map((subOrder) => (
                  <tr key={subOrder.id} className="border-b border-[#E5E7EB]">
                    <td className="py-2">
                      {subOrder.lotName} · {subOrder.orderNumber}
                    </td>
                    <td>{subOrder.supplierName}</td>
                    <td>
                      <StatusBadge status={subOrder.status} />
                    </td>
                    <td>
                      <StatusBadge status={subOrder.escrowStatus} />
                    </td>
                    <td>{subOrder.qcResult ?? "Belum diperiksa"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[#5B6475]">
            Kegagalan lot ini tidak mengubah status atau escrow sub-order
            lainnya.
          </p>
          {(order.status === "QC_FAILED" || order.status === "REWORK") && (
            <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-[#E5E7EB] pt-4">
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => handleLotDecision("partial")}
              >
                Terima jumlah parsial
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => handleLotDecision("cancel")}
              >
                Batalkan lot dan refund saldo
              </Button>
              {order.backupLots.length > 0 ? (
                <div className="flex items-end gap-2">
                  <label className="text-xs">
                    UMKM cadangan
                    <select
                      value={backupId}
                      onChange={(event) => setBackupId(event.target.value)}
                      className="mt-1 block border border-[#D1D5DB] px-2 py-2"
                    >
                      <option value="">Pilih cadangan</option>
                      {order.backupLots.map((backup) => (
                        <option key={backup.id} value={backup.id}>
                          {backup.supplierName} · Rp
                          {formatMoney(backup.totalAmount)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    size="sm"
                    disabled={busy || !backupId}
                    onClick={() => handleLotDecision("backup")}
                  >
                    Aktifkan cadangan
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-[#5B6475]">
                  Tidak ada UMKM cadangan untuk lot ini.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {(order.status === "COMPLETED" || (order.reviews?.length ?? 0) > 0) && (
        <section className="border-t border-[#E5E7EB] p-6">
          <OrderReviewPanel
            orderId={order.id}
            orderNumber={order.orderNumber}
            orderStatus={order.status}
            counterpartyName={order.supplierName}
            viewerRole="INDUSTRY"
            initialReviews={order.reviews ?? []}
          />
        </section>
      )}

      <section className="border-t border-[#E5E7EB] p-6">
        <h2 className="text-sm font-semibold text-[#0E1422]">
          Pembatalan order
        </h2>
        {isBeforeMaterial ? (
          <>
            <p className="mt-1 text-xs text-[#5B6475]">
              Refund Rp{formatMoney(cancellationPreview?.refundAmount ?? 0)};
              biaya administrasi {order.cancellationFeePercent}% sebesar Rp
              {formatMoney(cancellationPreview?.administrationFee ?? 0)}.
            </p>
            <Button
              className="mt-3"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => setShowCancelModal(true)}
            >
              Batalkan order
            </Button>
            {showCancelModal && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                role="dialog"
                aria-modal="true"
              >
                <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
                  <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                    Batalkan Order Ini?
                  </h3>
                  <p className="text-xs text-[#5B6475] leading-relaxed">
                    Order <strong>{order.orderNumber}</strong> akan dibatalkan
                    dengan estimasi refund{" "}
                    <strong className="font-mono text-[#0E1422]">
                      Rp{formatMoney(cancellationPreview?.refundAmount ?? 0)}
                    </strong>{" "}
                    dan biaya administrasi {order.cancellationFeePercent}% sebesar{" "}
                    <strong className="font-mono text-[#0E1422]">
                      Rp{formatMoney(cancellationPreview?.administrationFee ?? 0)}
                    </strong>
                    .
                  </p>
                  <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => setShowCancelModal(false)}
                      className="rounded-[4px] text-xs"
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={busy}
                      onClick={cancelBeforeMaterial}
                      className="rounded-[4px] text-xs font-semibold"
                    >
                      {busy ? "Membatalkan..." : "Ya, Batalkan Order"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : order.status !== "CANCELLED" &&
          order.status !== "FAILED" &&
          order.status !== "COMPLETED" ? (
          <form
            action={openCancellationDispute}
            className="mt-3 flex flex-wrap items-end gap-3"
          >
            <label className="text-xs">
              Nilai pekerjaan/bahan terbukti (Rp)
              <input
                name="demandAmount"
                type="number"
                min="0"
                step="1"
                className="mt-1 block border border-[#D1D5DB] px-3 py-2"
              />
            </label>
            <p className="max-w-xl text-xs text-[#5B6475]">
              Setelah bahan tiba atau siap kirim, kompensasi perlu diverifikasi
              admin berdasarkan bukti. Pengajuan akan membekukan saldo yang
              masih tertahan.
            </p>
            <Button type="submit" size="sm" variant="secondary">
              Ajukan pembatalan
            </Button>
          </form>
        ) : (
          <p className="mt-1 text-xs text-[#5B6475]">Order telah ditutup.</p>
        )}
      </section>
    </main>
  );
}
