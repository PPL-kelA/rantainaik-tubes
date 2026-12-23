"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import { decideDisputeAction } from "@/modules/escrow/dispute-actions";
import { failInactiveOrderAction } from "@/modules/orders/inactivity-actions";

interface LiveDispute {
  id: string;
  orderNumber: string;
  rfqNumber: string;
  buyerName: string;
  supplierName: string;
  reason: string;
  demand: string;
  status: string;
  frozenAmount: string;
  currentBalance: string;
  responseDeadlineAt: string;
  evidence: Array<{
    id: string;
    organizationId: string;
    fileUrl: string | null;
    text: string | null;
    createdAt: string;
  }>;
}

interface InactiveOrder {
  id: string;
  orderNumber: string;
  rfqNumber: string;
  supplierName: string;
  heldAmount: string;
}

export function AdminDisputeLiveClient({
  disputes,
  inactiveOrders,
}: {
  disputes: LiveDispute[];
  inactiveOrders: InactiveOrder[];
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(disputes[0]?.id ?? "");
  const [decision, setDecision] = useState("RELEASE_FULL");
  const [releaseGross, setReleaseGross] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [reworkDueAt, setReworkDueAt] = useState("");
  const [decisionReason, setDecisionReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const selected = disputes.find((dispute) => dispute.id === selectedId);

  async function submitDecision() {
    if (!selected) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    const formData = new FormData();
    formData.set("disputeId", selected.id);
    formData.set("decision", decision);
    formData.set("decisionReason", decisionReason);
    formData.set("splitReleaseGross", releaseGross);
    formData.set("splitRefundAmount", refundAmount);
    formData.set("reworkDueAt", reworkDueAt);
    const result = await decideDisputeAction(formData);
    setBusy(false);
    if (!result.success) setError(result.error ?? "Gagal menyimpan keputusan.");
    else {
      setMessage(
        ["Keputusan disimpan dan ledger escrow diproses.", result.warning]
          .filter(Boolean)
          .join(" ")
      );
      setDecisionReason("");
      router.refresh();
    }
  }

  async function failInactiveOrder(orderId: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    const result = await failInactiveOrderAction(orderId);
    setBusy(false);
    if (!result.success)
      setError(result.error ?? "Gagal menetapkan order FAILED.");
    else {
      setMessage(
        `Order ditetapkan FAILED. Refund Rp${Number(result.refundedAmount).toLocaleString("id-ID")}.`
      );
      router.refresh();
    }
  }

  const splitTotal =
    /^\d+$/.test(releaseGross) && /^\d+$/.test(refundAmount)
      ? BigInt(releaseGross || "0") + BigInt(refundAmount || "0")
      : null;

  return (
    <main className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
      <div className="p-6 sm:p-8">
        <PageHeader
          title="Penyelesaian Sengketa"
          category="Pusat Admin"
          description="Tinjau bukti kedua pihak, putuskan pembagian escrow, dan tangani order UMKM yang melewati masa tenggang."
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
        <h2 className="text-sm font-semibold">
          Order UMKM melewati masa tenggang
        </h2>
        {inactiveOrders.length === 0 ? (
          <p className="mt-3 text-sm text-[#5B6475]">
            Tidak ada order menunggu keputusan admin.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
            {inactiveOrders.map((order) => (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-mono text-xs">
                    {order.orderNumber} · {order.rfqNumber}
                  </p>
                  <p className="text-xs text-[#5B6475]">
                    {order.supplierName} · tertahan Rp
                    {Number(order.heldAmount).toLocaleString("id-ID")}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => failInactiveOrder(order.id)}
                >
                  Tetapkan FAILED & refund
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid min-h-[480px] lg:grid-cols-[320px_1fr]">
        <aside className="divide-y divide-[#E5E7EB] border-r border-[#E5E7EB]">
          <div className="p-5">
            <h2 className="text-sm font-semibold">Antrian sengketa</h2>
            <p className="mt-1 text-xs text-[#5B6475]">
              {disputes.filter((item) => item.status !== "RESOLVED").length}{" "}
              menunggu / ditelaah
            </p>
          </div>
          {disputes.map((dispute) => (
            <button
              key={dispute.id}
              type="button"
              onClick={() => setSelectedId(dispute.id)}
              className={`block w-full p-4 text-left ${selectedId === dispute.id ? "bg-[#EFF4FE]" : "hover:bg-[#FAFBFC]"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs">{dispute.orderNumber}</span>
                <StatusBadge status={dispute.status} />
              </div>
              <p className="mt-1 text-xs text-[#5B6475]">{dispute.reason}</p>
              <p className="mt-1 text-[11px] text-[#8B93A1]">
                Dana dibekukan Rp
                {Number(dispute.frozenAmount).toLocaleString("id-ID")}
              </p>
            </button>
          ))}
          {disputes.length === 0 && (
            <p className="p-5 text-xs text-[#5B6475]">Belum ada sengketa.</p>
          )}
        </aside>

        <section className="p-5">
          {!selected ? (
            <p className="text-sm text-[#5B6475]">
              Pilih sengketa untuk meninjau bukti.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                <div>
                  <h2 className="text-base font-semibold">
                    {selected.orderNumber} · {selected.rfqNumber}
                  </h2>
                  <p className="mt-1 text-xs text-[#5B6475]">
                    {selected.buyerName} ↔ {selected.supplierName}
                  </p>
                  <p className="mt-1 text-xs text-[#5B6475]">
                    {selected.reason} · tuntutan {selected.demand}
                  </p>
                </div>
                <StatusBadge status={selected.status} />
              </div>
              <div className="mt-4 grid gap-5 xl:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold">Bukti dan tanggapan</h3>
                  <p className="mt-1 text-xs text-[#5B6475]">
                    Dana dibekukan Rp
                    {Number(selected.frozenAmount).toLocaleString("id-ID")} ·
                    tenggat respons{" "}
                    {new Date(selected.responseDeadlineAt).toLocaleString(
                      "id-ID"
                    )}
                  </p>
                  <ol className="mt-3 space-y-3 border-l border-[#D1D5DB] pl-4">
                    {selected.evidence.map((entry) => (
                      <li key={entry.id} className="text-xs">
                        <p className="text-[#8B93A1]">
                          {new Date(entry.createdAt).toLocaleString("id-ID")} ·{" "}
                          {entry.organizationId}
                        </p>
                        {entry.text && (
                          <p className="mt-1 text-[#374151]">{entry.text}</p>
                        )}
                        {entry.fileUrl && (
                          <a
                            className="mt-1 inline-block text-[#2862E0] underline"
                            href={entry.fileUrl}
                          >
                            Lihat bukti
                          </a>
                        )}
                      </li>
                    ))}
                    {selected.evidence.length === 0 && (
                      <li className="text-xs text-[#5B6475]">
                        Belum ada bukti yang diunggah.
                      </li>
                    )}
                  </ol>
                </div>

                {selected.status !== "RESOLVED" && (
                  <div className="border border-[#E5E7EB] p-4">
                    <h3 className="text-sm font-semibold">Keputusan admin</h3>
                    <label className="mt-3 block text-xs font-medium">
                      Hasil
                      <select
                        value={decision}
                        onChange={(event) => setDecision(event.target.value)}
                        className="mt-1 block w-full border border-[#D1D5DB] px-3 py-2 text-sm"
                      >
                        <option value="RELEASE_FULL">Rilis penuh</option>
                        <option value="REFUND_FULL">Refund penuh</option>
                        <option value="SPLIT">Pembagian proporsional</option>
                        <option value="REWORK_FIRST">Rework dahulu</option>
                      </select>
                    </label>
                    {decision === "SPLIT" && (
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <label className="text-xs">
                          Rilis gross (Rp)
                          <input
                            value={releaseGross}
                            onChange={(event) =>
                              setReleaseGross(event.target.value)
                            }
                            type="number"
                            min="0"
                            step="1"
                            className="mt-1 block w-full border border-[#D1D5DB] px-2 py-2"
                          />
                        </label>
                        <label className="text-xs">
                          Refund (Rp)
                          <input
                            value={refundAmount}
                            onChange={(event) =>
                              setRefundAmount(event.target.value)
                            }
                            type="number"
                            min="0"
                            step="1"
                            className="mt-1 block w-full border border-[#D1D5DB] px-2 py-2"
                          />
                        </label>
                        <p
                          className={`col-span-2 text-xs ${splitTotal === BigInt(selected.frozenAmount) ? "text-[#15803D]" : "text-[#B91C1C]"}`}
                        >
                          Total pembagian{" "}
                          {splitTotal === null
                            ? "belum valid"
                            : `Rp${splitTotal.toLocaleString("id-ID")}`}{" "}
                          dari Rp
                          {Number(selected.frozenAmount).toLocaleString(
                            "id-ID"
                          )}{" "}
                          dibekukan.
                        </p>
                      </div>
                    )}
                    {decision === "REWORK_FIRST" && (
                      <label className="mt-3 block text-xs">
                        Tenggat rework
                        <input
                          type="datetime-local"
                          value={reworkDueAt}
                          onChange={(event) =>
                            setReworkDueAt(event.target.value)
                          }
                          className="mt-1 block w-full border border-[#D1D5DB] px-2 py-2"
                        />
                      </label>
                    )}
                    <label className="mt-3 block text-xs font-medium">
                      Alasan tertulis wajib
                      <textarea
                        rows={4}
                        maxLength={4000}
                        value={decisionReason}
                        onChange={(event) =>
                          setDecisionReason(event.target.value)
                        }
                        className="mt-1 block w-full border border-[#D1D5DB] px-3 py-2 text-sm"
                      />
                    </label>
                    <Button
                      className="mt-4"
                      size="sm"
                      disabled={busy || !decisionReason.trim()}
                      onClick={submitDecision}
                    >
                      Simpan keputusan
                    </Button>
                    <p className="mt-2 text-[11px] text-[#5B6475]">
                      Split wajib sama persis dengan dana beku. Komisi dipotong
                      dari bagian gross yang dirilis.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </section>
    </main>
  );
}
