"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import { decideSampleAction } from "@/modules/quotations/evaluation-actions";

export interface IndustrySampleItem {
  id: string;
  rfqNumber: string;
  rfqTitle: string;
  lotName: string | null;
  umkmName: string;
  status: "REQUESTED" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED";
  trackingNumber: string | null;
  submittedAt: string | null;
  decisionNote: string | null;
}

export function SampleReviewClient({
  samples: initialSamples,
}: {
  samples: IndustrySampleItem[];
}) {
  const router = useRouter();
  const [samples, setSamples] = useState(initialSamples);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [modalTarget, setModalTarget] = useState<{
    sample: IndustrySampleItem;
    decision: "APPROVED" | "REJECTED";
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [materialScore, setMaterialScore] = useState(5);
  const [workmanshipScore, setWorkmanshipScore] = useState(5);
  const [sizeScore, setSizeScore] = useState(5);
  const [finishingScore, setFinishingScore] = useState(5);
  const [submitting, setSubmitting] = useState(false);

  const openModal = (
    sample: IndustrySampleItem,
    decision: "APPROVED" | "REJECTED"
  ) => {
    setModalTarget({ sample, decision });
    setDecisionNote("");
    setMaterialScore(decision === "APPROVED" ? 5 : 3);
    setWorkmanshipScore(decision === "APPROVED" ? 5 : 3);
    setSizeScore(decision === "APPROVED" ? 5 : 3);
    setFinishingScore(decision === "APPROVED" ? 5 : 3);
  };

  async function submitDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!modalTarget || !decisionNote.trim()) return;
    setSubmitting(true);
    setNotice(null);

    const result = await decideSampleAction({
      sampleRequestId: modalTarget.sample.id,
      decision: modalTarget.decision,
      decisionNote: decisionNote.trim(),
      materialScore,
      workmanshipScore,
      sizeScore,
      finishingScore,
    });

    setSubmitting(false);
    if (!result.success) {
      setNotice({
        kind: "error",
        text: result.error ?? "Gagal menyimpan keputusan sampel.",
      });
      return;
    }

    setSamples((prev) =>
      prev.map((s) =>
        s.id === modalTarget.sample.id
          ? {
              ...s,
              status: modalTarget.decision,
              decisionNote: decisionNote.trim(),
            }
          : s
      )
    );
    setNotice({
      kind: "success",
      text:
        modalTarget.decision === "APPROVED"
          ? `Sampel dari ${modalTarget.sample.umkmName} disetujui.`
          : `Sampel dari ${modalTarget.sample.umkmName} ditolak.`,
    });
    setModalTarget(null);
    router.refresh();
  }

  return (
    <div className="border border-[#E5E7EB] bg-white">
      <div className="p-6 border-b border-[#E5E7EB]">
        <PageHeader
          className="border-b-0 pb-0"
          category="Evaluasi Mutu"
          title="Pemeriksaan Sampel"
          description="Tinjau pengiriman sampel UMKM dan catat penilaian 4 aspek berdasarkan standar acuan RFQ."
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
            className="grid gap-4 px-6 py-5 md:grid-cols-[1fr_220px] items-start"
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
              <p className="text-xs text-[#5B6475]">
                UMKM:{" "}
                <strong className="text-[#0E1422]">{sample.umkmName}</strong>
              </p>
              {sample.trackingNumber && (
                <p className="font-mono text-xs text-[#0E1422]">
                  Resi: {sample.trackingNumber}
                </p>
              )}
              {sample.decisionNote && (
                <p className="text-xs text-[#5B6475] bg-[#FAFBFC] border border-[#E5E7EB] rounded-[4px] px-3 py-2 mt-1">
                  Catatan keputusan: {sample.decisionNote}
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
              {sample.status === "SUBMITTED" && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => openModal(sample, "APPROVED")}
                    className="rounded-[4px] text-xs font-semibold"
                  >
                    Setujui
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openModal(sample, "REJECTED")}
                    className="rounded-[4px] text-xs font-semibold text-[#B91C1C]"
                  >
                    Tolak
                  </Button>
                </div>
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

      {/* Modal Penilaian & Keputusan Sampel */}
      {modalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[4px] border border-[#E5E7EB] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="font-heading text-base font-semibold text-[#0E1422]">
                  {modalTarget.decision === "APPROVED"
                    ? "Setujui Sampel Pra-Produksi"
                    : "Tolak Sampel Pra-Produksi"}
                </h3>
                <p className="text-xs text-[#5B6475]">
                  {modalTarget.sample.rfqNumber} · {modalTarget.sample.umkmName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalTarget(null)}
                className="text-[#8B93A1] hover:text-[#0E1422]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitDecision} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    label: "Bahan (1–5)",
                    val: materialScore,
                    set: setMaterialScore,
                  },
                  {
                    label: "Jahitan & Konstruksi (1–5)",
                    val: workmanshipScore,
                    set: setWorkmanshipScore,
                  },
                  { label: "Ukuran (1–5)", val: sizeScore, set: setSizeScore },
                  {
                    label: "Finishing & Dekorasi (1–5)",
                    val: finishingScore,
                    set: setFinishingScore,
                  },
                ].map((field) => (
                  <div key={field.label}>
                    <label className="block font-semibold text-[#0E1422] mb-1">
                      {field.label}
                    </label>
                    <select
                      value={field.val}
                      onChange={(e) => field.set(Number(e.target.value))}
                      className="w-full h-9 rounded-[4px] border border-[#8B93A1] bg-white px-2.5 text-xs"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-[#0E1422] mb-1">
                  {modalTarget.decision === "APPROVED"
                    ? "Catatan Persetujuan *"
                    : "Alasan Penolakan *"}
                </label>
                <textarea
                  required
                  rows={3}
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder={
                    modalTarget.decision === "APPROVED"
                      ? "Mis. Bahan, warna, dan jahitan sesuai standar acuan."
                      : "Mis. Ukuran lengan meleset 3 cm dari toleransi."
                  }
                  className="w-full rounded-[4px] border border-[#8B93A1] p-2.5 text-xs text-[#0E1422]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setModalTarget(null)}
                  className="rounded-[4px] text-xs"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting || !decisionNote.trim()}
                  className={`rounded-[4px] text-xs font-semibold text-white ${
                    modalTarget.decision === "APPROVED"
                      ? "bg-[#2862E0] hover:bg-[#2858B8]"
                      : "bg-[#DC2626] hover:bg-[#B91C1C]"
                  }`}
                >
                  {submitting
                    ? "Menyimpan..."
                    : modalTarget.decision === "APPROVED"
                      ? "Simpan Persetujuan"
                      : "Simpan Penolakan"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
