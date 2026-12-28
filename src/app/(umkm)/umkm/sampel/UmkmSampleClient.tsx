"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import { submitSampleAction } from "@/modules/quotations/evaluation-actions";

export interface UmkmSampleItem {
  id: string;
  rfqNumber: string;
  rfqTitle: string;
  lotName: string | null;
  status: "REQUESTED" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED";
  trackingNumber: string | null;
  deadline: string | null;
}

export function UmkmSampleClient({
  samples: initialSamples,
}: {
  samples: UmkmSampleItem[];
}) {
  const router = useRouter();
  const [samples, setSamples] = useState(initialSamples);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [modalSample, setModalSample] = useState<UmkmSampleItem | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [documentationUrl, setDocumentationUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const openSubmitModal = (sample: UmkmSampleItem) => {
    setModalSample(sample);
    setTrackingNumber("");
    setDocumentationUrl("");
    setNotes("");
  };

  async function handleSubmitSample(e: React.FormEvent) {
    e.preventDefault();
    if (!modalSample || !trackingNumber.trim()) return;
    setSubmitting(true);
    setNotice(null);

    const result = await submitSampleAction({
      sampleRequestId: modalSample.id,
      trackingNumber: trackingNumber.trim(),
      documentationUrl: documentationUrl.trim() || undefined,
      notes: notes.trim() || undefined,
    });

    setSubmitting(false);
    if (!result.success) {
      setNotice({
        kind: "error",
        text: result.error ?? "Gagal mencatat pengiriman sampel.",
      });
      return;
    }

    setSamples((prev) =>
      prev.map((s) =>
        s.id === modalSample.id
          ? {
              ...s,
              status: "SUBMITTED",
              trackingNumber: trackingNumber.trim(),
            }
          : s
      )
    );
    setNotice({
      kind: "success",
      text: `Pengiriman sampel untuk ${modalSample.rfqNumber} berhasil dicatat.`,
    });
    setModalSample(null);
    router.refresh();
  }

  return (
    <div className="border border-[#E5E7EB] bg-white">
      <div className="p-6 border-b border-[#E5E7EB]">
        <PageHeader
          className="border-b-0 pb-0"
          category="Pengujian Produk"
          title="Pengajuan Sampel"
          description="Catat nomor resi dan bukti pengiriman sampel untuk evaluasi industri."
        />
      </div>

      {notice && (
        <div
          className={`border-b border-[#E5E7EB] px-6 py-3 text-xs font-medium flex items-center justify-between ${
            notice.kind === "success"
              ? "bg-[#DCFCE7] text-[#166534]"
              : "bg-[#FEF2F2] text-[#B91C1C]"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      <div className="divide-y divide-[#E5E7EB]">
        {samples.map((sample) => (
          <div
            key={sample.id}
            className="grid gap-4 px-6 py-5 md:grid-cols-[1fr_200px] items-start"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-[#2862E0] bg-[#EFF4FE] px-2 py-0.5 rounded-[2px]">
                  {sample.rfqNumber}
                </span>
                {sample.lotName && (
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8] bg-[#EFF4FE] border border-[#2862E0]/25 px-2 py-0.5 rounded-[2px]">
                    Lot {sample.lotName}
                  </span>
                )}
              </div>
              <h2 className="text-sm font-semibold text-[#0E1422]">
                {sample.rfqTitle}
              </h2>
              {sample.deadline && (
                <p className="text-xs text-[#5B6475]">
                  Tenggat:{" "}
                  {new Date(sample.deadline).toLocaleDateString("id-ID")}
                </p>
              )}
              {sample.trackingNumber && (
                <p className="font-mono text-xs text-[#0E1422]">
                  Resi: {sample.trackingNumber}
                </p>
              )}
            </div>
            <div className="flex flex-col items-start md:items-end gap-2">
              <StatusBadge
                status={
                  sample.status === "APPROVED"
                    ? "SUCCESS"
                    : sample.status === "REJECTED"
                      ? "REJECTED"
                      : "PENDING"
                }
              >
                {sample.status}
              </StatusBadge>
              {sample.status === "REQUESTED" && (
                <Button
                  size="sm"
                  onClick={() => openSubmitModal(sample)}
                  className="rounded-[4px] text-xs font-semibold"
                >
                  Catat Pengiriman
                </Button>
              )}
            </div>
          </div>
        ))}
        {samples.length === 0 && (
          <p className="px-6 py-10 text-center text-sm text-[#5B6475]">
            Belum ada permintaan sampel.
          </p>
        )}
      </div>

      {/* Modal Catat Pengiriman Sampel */}
      {modalSample && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  Catat Pengiriman Sampel
                </h3>
                <p className="text-xs text-[#5B6475]">
                  {modalSample.rfqNumber} · {modalSample.rfqTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalSample(null)}
                className="text-[#8B93A1] hover:text-[#0E1422]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitSample} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Nomor Resi Pengiriman *
                </label>
                <input
                  type="text"
                  required
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Contoh: JNE1234567890"
                  className="w-full h-9 rounded-[4px] border border-[#8B93A1] px-3 font-mono text-xs text-[#0E1422]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  URL Foto / Dokumentasi Sampel (Opsional)
                </label>
                <input
                  type="url"
                  value={documentationUrl}
                  onChange={(e) => setDocumentationUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-9 rounded-[4px] border border-[#8B93A1] px-3 text-xs text-[#0E1422]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  Catatan Pengiriman (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mis. Dikirim dalam kotak karton berisi 1 pcs ukuran L."
                  className="w-full rounded-[4px] border border-[#8B93A1] p-2.5 text-xs text-[#0E1422]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalSample(null)}
                  className="rounded-[4px] text-xs"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting || trackingNumber.trim().length < 3}
                  className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white hover:bg-[#2858B8]"
                >
                  {submitting ? "Menyimpan..." : "Simpan Pengiriman"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
