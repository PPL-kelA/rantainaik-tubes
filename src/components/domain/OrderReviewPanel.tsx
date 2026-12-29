"use client";

import React, { useState } from "react";
import { Star, CheckCircle2, Lock } from "lucide-react";
import { submitReviewAction } from "@/modules/reviews/actions";
import { Button } from "@/components/ui";

export interface SerializedReview {
  id: string;
  reviewerRole: "INDUSTRY" | "UMKM" | "ADMIN";
  reviewerName: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

interface OrderReviewPanelProps {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  counterpartyName: string;
  viewerRole: "INDUSTRY" | "UMKM";
  initialReviews: SerializedReview[];
}

export function OrderReviewPanel({
  orderId,
  orderNumber,
  orderStatus,
  counterpartyName,
  viewerRole,
  initialReviews,
}: OrderReviewPanelProps) {
  const [reviews, setReviews] = useState<SerializedReview[]>(initialReviews);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const myReview = reviews.find((r) => r.reviewerRole === viewerRole);
  const isCompleted = orderStatus === "COMPLETED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await submitReviewAction({
        orderId,
        rating,
        comment: comment.trim() || undefined,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setReviews((prev) => [
        {
          id: res.review.id,
          reviewerRole: res.review.reviewerRole,
          reviewerName: "Organisasi Anda",
          rating: res.review.rating,
          comment: res.review.comment,
          createdAt: res.review.createdAt,
        },
        ...prev,
      ]);
      setComment("");
      setSuccess(
        "Ulasan berhasil dikirim dan bersifat final (tidak dapat diubah)."
      );
      window.dispatchEvent(new Event("rn-notif-refresh"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-[4px] border border-[#E5E7EB] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
        <div>
          <h3 className="font-heading text-sm font-semibold text-[#0E1422]">
            Ulasan Dua Arah — {orderNumber}
          </h3>
          <p className="text-xs text-[#5B6475] mt-0.5">
            Penilaian dikirim satu kali setelah order selesai dan tidak dapat
            diubah.
          </p>
        </div>
        {myReview ? (
          <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#15803D]">
            <CheckCircle2 className="h-3 w-3" />
            Sudah Diulas
          </span>
        ) : !isCompleted ? (
          <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#F1F3F5] px-2 py-0.5 font-mono text-[10px] font-medium text-[#5B6475]">
            <Lock className="h-3 w-3" />
            Menunggu Selesai
          </span>
        ) : null}
      </div>

      {error && (
        <div className="rounded-[4px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-[4px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs text-[#15803D]">
          {success}
        </div>
      )}

      {/* Existing Reviews */}
      {reviews.length > 0 && (
        <div className="space-y-2.5">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFC] p-3.5 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#0E1422]">
                    {rev.reviewerName}
                  </span>
                  <span className="rounded-[2px] bg-[#EFF4FE] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#2862E0]">
                    {rev.reviewerRole === "INDUSTRY" ? "Industri" : "UMKM"}
                  </span>
                </div>
                <div
                  className="flex items-center gap-0.5"
                  aria-label={`Rating ${rev.rating} dari 5`}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`h-3.5 w-3.5 ${
                        star <= rev.rating
                          ? "fill-[#D97706] text-[#D97706]"
                          : "text-[#D1D5DB]"
                      }`}
                    />
                  ))}
                </div>
              </div>
              {rev.comment && (
                <p className="text-xs text-[#374151] leading-relaxed">
                  {rev.comment}
                </p>
              )}
              <p className="font-mono text-[10px] text-[#8B93A1]">
                {new Date(rev.createdAt).toLocaleString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Review Form */}
      {isCompleted && !myReview && (
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#0E1422]">
              Beri rating untuk{" "}
              <span className="font-semibold">{counterpartyName}</span>
            </label>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= (hoverRating || rating);
                return (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} bintang`}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-0.5 rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#2862E0]"
                  >
                    <Star
                      className={`h-5 w-5 transition-colors ${
                        active
                          ? "fill-[#D97706] text-[#D97706]"
                          : "text-[#D1D5DB]"
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 font-mono text-xs font-semibold text-[#0E1422]">
                {rating}/5
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#0E1422]">
              Komentar ulasan (opsional)
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder={
                viewerRole === "INDUSTRY"
                  ? "Bagikan pengalaman kualitas jahitan, ketepatan waktu, dan komunikasi UMKM..."
                  : "Bagikan pengalaman kejelasan spesifikasi, ketepatan pendanaan, dan komunikasi pembeli..."
              }
              className="w-full rounded-[4px] border border-[#E5E7EB] px-3 py-2 text-xs text-[#0E1422] focus:border-[#2862E0] focus:outline-none focus:ring-1 focus:ring-[#2862E0]"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#5B6475]">
              Setelah dikirim, ulasan terkunci permanen.
            </span>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="rounded-[4px] bg-[#2862E0] text-xs font-semibold text-white hover:bg-[#2858B8]"
            >
              {submitting ? "Mengirim..." : "Kirim Ulasan"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
