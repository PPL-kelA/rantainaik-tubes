"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  addDisputeEvidenceAction,
  openDisputeAction,
} from "@/modules/escrow/dispute-actions";
import { Button, PageHeader, StatusBadge } from "@/components/ui";

interface PortalDispute {
  id: string;
  orderNumber: string;
  reason: string;
  demand: string;
  status: string;
  frozenAmount: string;
  responseDeadlineAt: string;
  evidence: Array<{
    id: string;
    organizationId: string;
    fileUrl: string | null;
    text: string | null;
    createdAt: string;
  }>;
}

interface DisputePortalProps {
  orders: Array<{
    id: string;
    orderNumber: string;
    title: string;
    heldBalance: string;
  }>;
  disputes: PortalDispute[];
}

const reasons = [
  ["SPECIFICATION", "Tidak sesuai spesifikasi"],
  ["DEFECT", "Cacat"],
  ["LATE", "Terlambat"],
  ["UMKM_INACTIVE", "UMKM tidak aktif"],
  ["CANCELLATION", "Pembatalan"],
  ["PAYMENT", "Pembayaran"],
  ["OTHER", "Lainnya"],
];

const demands = [
  ["REFUND_FULL", "Refund penuh"],
  ["REFUND_PARTIAL", "Refund parsial"],
  ["RELEASE", "Rilis dana"],
  ["COMPENSATION", "Kompensasi"],
];

export function DisputePortal({ orders, disputes }: DisputePortalProps) {
  const router = useRouter();
  const [selectedOrderId, setSelectedOrderId] = useState(orders[0]?.id ?? "");
  const [selectedDemand, setSelectedDemand] = useState("REFUND_FULL");
  const [demandAmount, setDemandAmount] = useState(
    orders[0]?.heldBalance ?? ""
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedOrder =
    orders.find((order) => order.id === selectedOrderId) ?? orders[0];
  const maxHeldBalance = Number(selectedOrder?.heldBalance ?? "0");

  function handleOrderChange(orderId: string) {
    setSelectedOrderId(orderId);
    const nextOrder = orders.find((o) => o.id === orderId);
    if (selectedDemand === "REFUND_FULL" && nextOrder) {
      setDemandAmount(nextOrder.heldBalance);
    }
  }

  function handleDemandChange(demand: string) {
    setSelectedDemand(demand);
    if (demand === "REFUND_FULL" && selectedOrder) {
      setDemandAmount(selectedOrder.heldBalance);
    }
  }

  async function submitOpen(formData: FormData) {
    setError(null);
    setMessage(null);
    const result = await openDisputeAction(formData);
    if (!result.success) {
      setError(result.error ?? "Gagal membuka sengketa.");
      return;
    }
    setMessage("Sengketa dibuka dan saldo escrow yang tersisa dibekukan.");
    router.refresh();
  }

  async function submitEvidence(formData: FormData) {
    setError(null);
    setMessage(null);
    const result = await addDisputeEvidenceAction(formData);
    if (!result.success) {
      setError(result.error ?? "Gagal mengirim bukti sengketa.");
      return;
    }
    setMessage("Bukti berhasil ditambahkan.");
    router.refresh();
  }

  return (
    <main className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      <div className="p-6 sm:p-8">
        <PageHeader
          title="Pusat Sengketa"
          category="Order & Eskalasi"
          description="Ajukan sengketa berbasis bukti, pantau tenggat tanggapan, dan ikuti keputusan admin."
          className="border-b-0 pb-0"
        />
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

      <section className="p-6">
        <h2 className="text-sm font-semibold text-[#0E1422]">Buka sengketa</h2>
        <p className="mt-1 text-xs text-[#5B6475]">
          Dana yang belum dirilis akan dibekukan. Pihak lawan memiliki waktu 3 x
          24 jam untuk menanggapi.
        </p>
        {orders.length === 0 ? (
          <p className="mt-4 text-sm text-[#5B6475]">
            Belum ada order yang dapat dipilih.
          </p>
        ) : (
          <form action={submitOpen} className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="text-xs font-medium text-[#374151]">
              Order
              <select
                name="orderId"
                required
                value={selectedOrderId}
                onChange={(e) => handleOrderChange(e.target.value)}
                className="mt-1 block w-full rounded-[4px] border border-[#D1D5DB] px-3 py-2 text-sm"
              >
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.orderNumber} — {order.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-[#374151]">
              Alasan
              <select
                name="reason"
                required
                className="mt-1 block w-full rounded-[4px] border border-[#D1D5DB] px-3 py-2 text-sm"
              >
                {reasons.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-[#374151]">
              Tuntutan
              <select
                name="demand"
                required
                value={selectedDemand}
                onChange={(e) => handleDemandChange(e.target.value)}
                className="mt-1 block w-full rounded-[4px] border border-[#D1D5DB] px-3 py-2 text-sm"
              >
                {demands.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-[#374151]">
              Nominal tuntutan (rupiah)
              <input
                name="demandAmount"
                type="number"
                min="0"
                max={maxHeldBalance > 0 ? maxHeldBalance : undefined}
                step="1"
                value={demandAmount}
                onChange={(e) => setDemandAmount(e.target.value)}
                className="mt-1 block w-full rounded-[4px] border border-[#D1D5DB] px-3 py-2 font-mono text-sm"
              />
              <span className="mt-1 block text-[11px] font-normal text-[#5B6475]">
                Maksimal sesuai saldo escrow tertahan:{" "}
                <strong className="font-mono text-[#0E1422]">
                  Rp{maxHeldBalance.toLocaleString("id-ID")}
                </strong>
                . Anda tetap dapat mengubah nominal sesuai kebutuhan.
              </span>
            </label>
            <label className="text-xs font-medium text-[#374151] md:col-span-2">
              Uraian kejadian
              <textarea
                name="description"
                rows={3}
                maxLength={4000}
                className="mt-1 block w-full border border-[#D1D5DB] px-3 py-2 text-sm"
              />
            </label>
            <div className="md:col-span-2">
              <Button type="submit" size="sm">
                Ajukan sengketa
              </Button>
            </div>
          </form>
        )}
      </section>

      <section className="divide-y divide-[#E5E7EB]">
        <div className="p-6">
          <h2 className="text-sm font-semibold text-[#0E1422]">
            Sengketa dan bukti
          </h2>
        </div>
        {disputes.length === 0 ? (
          <p className="px-6 py-8 text-sm text-[#5B6475]">
            Belum ada sengketa untuk organisasi ini.
          </p>
        ) : (
          disputes.map((dispute) => (
            <article key={dispute.id} className="space-y-4 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-[#5B6475]">
                    {dispute.orderNumber}
                  </p>
                  <h3 className="mt-1 text-sm font-semibold text-[#0E1422]">
                    {dispute.reason} · {dispute.demand}
                  </h3>
                </div>
                <StatusBadge status={dispute.status} />
              </div>
              <p className="text-xs text-[#5B6475]">
                Dana dibekukan Rp
                {Number(dispute.frozenAmount).toLocaleString("id-ID")} · Tenggat
                tanggapan{" "}
                {new Date(dispute.responseDeadlineAt).toLocaleString("id-ID")}
              </p>
              <ol className="space-y-2 border-l border-[#D1D5DB] pl-4">
                {dispute.evidence.map((entry) => (
                  <li key={entry.id} className="text-xs text-[#374151]">
                    <span className="text-[#8B93A1]">
                      {new Date(entry.createdAt).toLocaleString("id-ID")}
                    </span>
                    {entry.text && <p className="mt-1">{entry.text}</p>}
                    {entry.fileUrl && (
                      <a
                        href={entry.fileUrl}
                        className="mt-1 inline-block text-[#2862E0] underline"
                      >
                        Lihat bukti
                      </a>
                    )}
                  </li>
                ))}
              </ol>
              {dispute.status !== "RESOLVED" && (
                <form
                  action={submitEvidence}
                  className="grid gap-3 md:grid-cols-2"
                >
                  <input type="hidden" name="disputeId" value={dispute.id} />
                  <textarea
                    name="text"
                    rows={2}
                    maxLength={4000}
                    placeholder="Tulis tanggapan atau keterangan bukti"
                    className="border border-[#D1D5DB] px-3 py-2 text-sm"
                  />
                  <div className="flex flex-col gap-2">
                    <input
                      type="file"
                      name="evidence"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      className="text-xs"
                    />
                    <Button type="submit" size="sm" variant="secondary">
                      Kirim tanggapan / bukti
                    </Button>
                  </div>
                </form>
              )}
            </article>
          ))
        )}
      </section>
    </main>
  );
}
