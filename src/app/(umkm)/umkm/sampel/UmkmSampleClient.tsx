"use client";

import { useState } from "react";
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

export function UmkmSampleClient({ samples }: { samples: UmkmSampleItem[] }) {
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(id: string) {
    const trackingNumber = window.prompt("Nomor resi pengiriman sampel");
    if (!trackingNumber?.trim()) return;
    const documentationUrl =
      window.prompt("URL dokumentasi sampel (opsional)") || undefined;
    const result = await submitSampleAction({
      sampleRequestId: id,
      trackingNumber: trackingNumber.trim(),
      documentationUrl,
    });
    setNotice(
      result.success
        ? "Sampel berhasil dicatat sebagai dikirim."
        : (result.error ?? "Gagal mencatat pengiriman sampel.")
    );
  }

  return (
    <div className="border border-[#E5E7EB] bg-white">
      <PageHeader
        category="Pengujian Produk"
        title="Pengajuan Sampel"
        description="Kirim bukti pengiriman sampel untuk evaluasi industri."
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
              {sample.deadline && (
                <p className="mt-1 text-xs text-[#5B6475]">
                  Tenggat:{" "}
                  {new Date(sample.deadline).toLocaleDateString("id-ID")}
                </p>
              )}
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
              {sample.status === "REQUESTED" && (
                <Button size="sm" onClick={() => submit(sample.id)}>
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
    </div>
  );
}
