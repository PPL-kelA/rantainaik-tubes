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
  Object.fromEntries(sizes.map((size) => [size, 0])) as Record<string, number>;

const formatMoney = (value: string | number) =>
  Number(value).toLocaleString("id-ID");

export function OrderQcClient({ order }: OrderQcClientProps) {
  const router = useRouter();
  const sizes = order.sizeNames.length
    ? order.sizeNames
    : ["S", "M", "L", "XL"];
  const [result, setResult] = useState<QcResult>("PASSED");
  const [acceptedBySize, setAcceptedBySize] = useState(() =>
    emptyCounts(sizes)
  );
  const [rejectedBySize, setRejectedBySize] = useState(() =>
    emptyCounts(sizes)
  );
  const [defects, setDefects] = useState<
    Array<{ size: string; type: QcDefectType; quantity: number }>
  >([{ size: sizes[0], type: "SEWING", quantity: 1 }]);
  const [note, setNote] = useState("");
  const [reworkDueAt, setReworkDueAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [releaseNotice, setReleaseNotice] = useState<string | null>(null);
  const [backupId, setBackupId] = useState("");
  const isBeforeMaterial =
    order.status === "AWAITING_FUNDING" || order.status === "CONFIRMED";

  async function submitQc(formData: FormData) {
    setBusy(true);
    setError(null);
    setMessage(null);
    formData.set(
      "qc",
      JSON.stringify({
        result,
        acceptedBySize,
        rejectedBySize,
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
    if (!window.confirm("Batalkan order ini dan proses refund sesuai aturan?"))
      return;
    setBusy(true);
    const response = await cancelOrderAction(order.id);
    setBusy(false);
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
            <Link
              href={`/industri/sengketa?orderId=${order.id}`}
              className="text-sm font-medium text-[#2862E0] underline"
            >
              Buka sengketa
            </Link>
          }
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusBadge status={order.status} />
          <StatusBadge status={order.escrowStatus} />
        </div>
      </div>

      {message && (
        <p
          role="status"
          className="bg-[#F0FDF4] px-6 py-3 text-sm text-[#15803D]"
        >
          {message}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="bg-[#FEF2F2] px-6 py-3 text-sm text-[#B91C1C]"
        >
          {error}
        </p>
      )}
      {releaseNotice && (
        <p className="bg-[#EFF4FE] px-6 py-3 text-sm text-[#1E40AF]">
          {releaseNotice}
        </p>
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
          <ol className="mt-5 space-y-3 border-l border-[#D1D5DB] pl-4">
            {order.milestones.map((milestone) => (
              <li key={milestone.id} className="text-xs">
                <div className="font-medium text-[#0E1422]">
                  {milestone.stage}
                </div>
                <div className="text-[#5B6475]">
                  {milestone.status}
                  {milestone.completedAt
                    ? ` · ${new Date(milestone.completedAt).toLocaleDateString("id-ID")}`
                    : ""}
                </div>
                {milestone.evidenceUrl && (
                  <a
                    href={milestone.evidenceUrl}
                    className="text-[#2862E0] underline"
                  >
                    Bukti milestone
                  </a>
                )}
              </li>
            ))}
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

        <div className="border border-[#E5E7EB] p-4">
          <h2 className="text-sm font-semibold text-[#0E1422]">
            Penerimaan dan QC
          </h2>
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
                      <th className="py-2 px-2">Diterima</th>
                      <th className="py-2 pl-2">Reject</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sizes.map((size) => (
                      <tr key={size} className="border-b border-[#F1F3F5]">
                        <th className="py-2 pr-2 text-left font-medium">
                          {size}
                        </th>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="0"
                            required
                            value={acceptedBySize[size] ?? 0}
                            onChange={(event) =>
                              setAcceptedBySize({
                                ...acceptedBySize,
                                [size]: Number(event.target.value),
                              })
                            }
                            className="w-24 border border-[#D1D5DB] px-2 py-1"
                          />
                        </td>
                        <td className="py-2 pl-2">
                          <input
                            type="number"
                            min="0"
                            required
                            value={rejectedBySize[size] ?? 0}
                            onChange={(event) =>
                              setRejectedBySize({
                                ...rejectedBySize,
                                [size]: Number(event.target.value),
                              })
                            }
                            className="w-24 border border-[#D1D5DB] px-2 py-1"
                          />
                        </td>
                      </tr>
                    ))}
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
                    <button
                      type="button"
                      className="text-xs text-[#B91C1C]"
                      onClick={() =>
                        setDefects(defects.filter((_, row) => row !== index))
                      }
                    >
                      Hapus
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="text-xs text-[#2862E0] underline"
                  onClick={() =>
                    setDefects([
                      ...defects,
                      { size: sizes[0], type: "SEWING", quantity: 1 },
                    ])
                  }
                >
                  Tambah rincian cacat
                </button>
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
          {order.qcRecords.map((record) => (
            <article
              key={record.id}
              className="mt-4 border-t border-[#E5E7EB] pt-3 text-xs"
            >
              <p className="font-semibold">
                {record.isReinspection ? "QC ulang" : "QC"} · {record.result}
              </p>
              <p className="text-[#5B6475]">
                {new Date(record.createdAt).toLocaleString("id-ID")}
              </p>
              {record.note && <p className="mt-1">{record.note}</p>}
              <p className="mt-1">
                Diterima: {JSON.stringify(record.acceptedBySize)} · Reject:{" "}
                {JSON.stringify(record.rejectedBySize)}
              </p>
              {record.defects.map((defect, index) => (
                <p key={`${record.id}-${index}`} className="text-[#5B6475]">
                  {defectLabels[defect.type]} · {defect.size} ·{" "}
                  {defect.quantity}
                </p>
              ))}
              <div className="mt-2 flex gap-2">
                {record.evidenceUrls.map((url) => (
                  <a key={url} href={url} className="text-[#2862E0] underline">
                    Foto bukti
                  </a>
                ))}
              </div>
            </article>
          ))}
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
              onClick={cancelBeforeMaterial}
            >
              Batalkan order
            </Button>
          </>
        ) : order.status !== "CANCELLED" && order.status !== "FAILED" ? (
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
