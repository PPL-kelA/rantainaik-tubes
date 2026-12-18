"use client";

import { useState } from "react";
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
  samples,
}: {
  samples: IndustrySampleItem[];
}) {
  const [notice, setNotice] = useState<string | null>(null);

  async function decide(id: string, decision: "APPROVED" | "REJECTED") {
    const note = window.prompt(
      decision === "APPROVED" ? "Catatan persetujuan" : "Alasan penolakan"
    );
    if (!note?.trim()) return;
    const result = await decideSampleAction({
      sampleRequestId: id,
      decision,
      decisionNote: note.trim(),
      materialScore: 5,
      workmanshipScore: 5,
      sizeScore: 5,
      finishingScore: 5,
    });
    setNotice(
      result.success
        ? "Keputusan sampel berhasil disimpan."
        : (result.error ?? "Gagal menyimpan keputusan sampel.")
    );
  }

  return (
    <div className="border border-[#E5E7EB] bg-white">
      <PageHeader
        category="Evaluasi Mutu"
        title="Pemeriksaan Sampel"
        description="Tinjau pengiriman sampel UMKM dan catat keputusan berdasarkan standar acuan RFQ."
      />
      {notice && (
        <p className="border-b border-[#E5E7EB] px-6 py-3 text-sm">{notice}</p>
      )}
      <div className="divide-y divide-[#E5E7EB]">
        {samples.map((sample) => (
          <div
            key={sample.id}
            className="grid gap-4 px-6 py-5 md:grid-cols-[1fr_180px]"
          >
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-[#2862E0]">
                  {sample.rfqNumber}
                </span>
                {sample.lotName && (
                  <span className="text-xs text-[#5B6475]">
                    Lot {sample.lotName}
                  </span>
                )}
              </div>
              <h2 className="text-sm font-semibold text-[#0E1422]">
                {sample.rfqTitle}
              </h2>
              <p className="mt-1 text-xs text-[#5B6475]">
                UMKM: {sample.umkmName}
              </p>
              {sample.trackingNumber && (
                <p className="mt-1 font-mono text-xs">
                  Resi: {sample.trackingNumber}
                </p>
              )}
            </div>
            <div className="flex flex-col items-end gap-2">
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
                    onClick={() => decide(sample.id, "APPROVED")}
                  >
                    Setujui
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => decide(sample.id, "REJECTED")}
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
    </div>
  );
}
