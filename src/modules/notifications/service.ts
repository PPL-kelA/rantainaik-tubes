import { db } from "@/lib/db";

export type NotificationCategory =
  | "UNDANGAN"
  | "ADDENDUM"
  | "PENAWARAN"
  | "SAMPEL"
  | "ORDER"
  | "MILESTONE"
  | "QC"
  | "ULASAN"
  | "TIKET"
  | "ESCROW"
  | "SENGKETA"
  | "AKUN";

export interface InboxNotification {
  id: string;
  subject: string;
  sender: string;
  recipient: string;
  category: NotificationCategory;
  statusTag: "INFO" | "SUCCESS" | "WARNING" | "ACTION";
  preview: string;
  body: string;
  rows: Array<{ label: string; value: string }>;
  imageUrl?: string | null;
  actionLabel?: string;
  actionHref?: string;
  createdAt: string;
}

const fmtRp = (val: bigint | number) =>
  `Rp${Number(val).toLocaleString("id-ID")}`;

export async function listNotificationsForUser(params: {
  role: "INDUSTRY" | "UMKM" | "ADMIN";
  organizationId: string | null;
  organizationName: string | null;
}): Promise<InboxNotification[]> {
  const { role, organizationId } = params;
  const recipientName = params.organizationName || role;
  const items: InboxNotification[] = [];

  if (role === "UMKM" && organizationId) {
    const [
      invitations,
      quotations,
      samples,
      orders,
      payoutAccount,
      docs,
      reviews,
      disputes,
      qcRecords,
      bugReports,
      milestones,
      lotOffers,
    ] = await Promise.all([
      db.rfqInvitation.findMany({
        where: { umkmOrgId: organizationId },
        include: {
          rfq: {
            include: {
              industryOrg: { select: { name: true, city: true } },
              items: { select: { totalQuantity: true } },
              addendums: { orderBy: { addendumNumber: "desc" }, take: 3 },
            },
          },
        },
        orderBy: { invitedAt: "desc" },
        take: 20,
      }),
      db.quotation.findMany({
        where: { umkmOrgId: organizationId },
        include: {
          rfq: {
            include: {
              industryOrg: { select: { name: true } },
              addendums: { orderBy: { addendumNumber: "desc" }, take: 1 },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 20,
      }),
      db.sampleRequest.findMany({
        where: { umkmOrgId: organizationId },
        include: {
          rfq: {
            include: { industryOrg: { select: { name: true } } },
          },
          rfqLot: { select: { name: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 15,
      }),
      db.order.findMany({
        where: { umkmOrgId: organizationId },
        include: {
          rfq: { include: { industryOrg: { select: { name: true } } } },
          escrowAccount: {
            include: {
              entries: { orderBy: { createdAt: "desc" }, take: 5 },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 15,
      }),
      db.payoutAccount.findFirst({ where: { organizationId } }),
      db.document.findMany({
        where: { organizationId },
        orderBy: { updatedAt: "desc" },
        take: 5,
      }),
      db.review.findMany({
        where: {
          OR: [
            { reviewerOrgId: organizationId },
            { revieweeOrgId: organizationId },
          ],
        },
        include: {
          order: { select: { orderNumber: true } },
          reviewerOrg: { select: { name: true } },
          revieweeOrg: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      db.dispute.findMany({
        where: { order: { umkmOrgId: organizationId } },
        include: { order: { select: { orderNumber: true } } },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
      db.qcRecord.findMany({
        where: { order: { umkmOrgId: organizationId } },
        include: {
          order: {
            select: {
              orderNumber: true,
              rfq: { include: { industryOrg: { select: { name: true } } } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
      db.bugReport.findMany({
        where: { reporterOrgId: organizationId },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
      db.orderMilestone.findMany({
        where: {
          order: { umkmOrgId: organizationId },
          status: { not: "PENDING" },
        },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              rfq: { include: { industryOrg: { select: { name: true } } } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 25,
      }),
      db.auditLog.findMany({
        where: { entity: "RFQ_LOT", action: "OPEN_LOT_OFFERED" },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    // 1. Undangan RFQ
    for (const inv of invitations) {
      const totalQty = inv.rfq.items.reduce((s, it) => s + it.totalQuantity, 0);
      items.push({
        id: `inv:${inv.id}`,
        subject: `Undangan RFQ: ${inv.rfq.title} (${inv.rfq.rfqNumber})`,
        sender: inv.rfq.industryOrg.name,
        recipient: recipientName,
        category: "UNDANGAN",
        statusTag: "ACTION",
        preview: `Anda diundang untuk menawar ${inv.rfq.rfqNumber} (${totalQty} pcs).`,
        body: `${inv.rfq.industryOrg.name} mengundang organisasi Anda untuk meninjau spesifikasi dan mengajukan penawaran pada pengadaan ${inv.rfq.title}. Silakan buka rincian RFQ untuk menyetujui atau mengajukan penawaran sebelum tenggat waktu berakhir.`,
        rows: [
          { label: "Nomor RFQ", value: inv.rfq.rfqNumber },
          {
            label: "Pengundang",
            value: `${inv.rfq.industryOrg.name} (${inv.rfq.industryOrg.city})`,
          },
          { label: "Mode Alokasi", value: inv.rfq.allocationMode },
          {
            label: "Total Kuantitas",
            value: `${totalQty.toLocaleString("id-ID")} pcs`,
          },
          {
            label: "Tenggat Penawaran",
            value: inv.rfq.quotationDeadline.toLocaleDateString("id-ID"),
          },
        ],
        actionLabel: "Lihat Undangan & Ajukan Penawaran",
        actionHref: `/umkm/rfq/${inv.rfq.rfqNumber}`,
        createdAt: inv.invitedAt.toISOString(),
      });
    }

    // 2. Status Penawaran (Revisi, Addendum, Diterima, Ditolak, Terkirim)
    for (const q of quotations) {
      const terms =
        q.requestedTerms && typeof q.requestedTerms === "object"
          ? (q.requestedTerms as Record<string, unknown>)
          : null;
      const revNote =
        typeof terms?.revisionNote === "string" ? terms.revisionNote : null;
      const isActionable =
        q.status === "REVISION_REQUESTED" || q.status === "NEEDS_CONFIRMATION";
      const labelByStatus: Record<string, string> = {
        SUBMITTED: "Penawaran Berhasil Dikirim",
        RESUBMITTED: `Revisi Penawaran v${q.version} Terkirim`,
        REVISION_REQUESTED: "Permintaan Revisi dari Pembeli",
        NEEDS_CONFIRMATION: "Perlu Konfirmasi Addendum RFQ",
        ACCEPTED: "Selamat! Penawaran Anda Diterima",
        REJECTED: "Penawaran Tidak Terpilih",
        WITHDRAWN: "Penawaran Berhasil Ditarik",
      };
      const subjectPrefix = labelByStatus[q.status];
      if (!subjectPrefix) continue;

      items.push({
        id: `quo:${q.id}:${q.status}:${q.version}`,
        subject: `${subjectPrefix} — ${q.rfq.rfqNumber}`,
        sender:
          q.status === "REVISION_REQUESTED" ||
          q.status === "ACCEPTED" ||
          q.status === "REJECTED" ||
          q.status === "NEEDS_CONFIRMATION"
            ? q.rfq.industryOrg.name
            : "Sistem RantaiNaik",
        recipient: recipientName,
        category: q.status === "NEEDS_CONFIRMATION" ? "ADDENDUM" : "PENAWARAN",
        statusTag:
          q.status === "ACCEPTED"
            ? "SUCCESS"
            : isActionable
              ? "ACTION"
              : q.status === "REJECTED" || q.status === "WITHDRAWN"
                ? "WARNING"
                : "INFO",
        preview:
          revNote ??
          `Nilai penawaran ${fmtRp(q.totalAmount)} · Status: ${q.status}`,
        body:
          q.status === "NEEDS_CONFIRMATION"
            ? `Pihak industri telah menerbitkan addendum resmi pada ${q.rfq.rfqNumber}. Mohon tinjau perubahan terbaru lalu konfirmasi apakah penawaran Anda tetap berlaku atau perlu direvisi.`
            : q.status === "REVISION_REQUESTED"
              ? `Pembeli meminta 1 putaran revisi / klarifikasi untuk penawaran Anda pada ${q.rfq.rfqNumber}.${revNote ? ` Catatan pembeli: "${revNote}"` : ""}`
              : q.status === "ACCEPTED"
                ? `Penawaran Anda sebesar ${fmtRp(q.totalAmount)} pada ${q.rfq.rfqNumber} telah ditetapkan sebagai pemenang. Pantau pembuatan PO dan pendanaan escrow di menu Dana & Escrow.`
                : `Status terbaru penawaran Anda untuk ${q.rfq.title} (${q.rfq.rfqNumber}) adalah ${q.status}.`,
        rows: [
          { label: "Nomor RFQ", value: q.rfq.rfqNumber },
          { label: "Judul", value: q.rfq.title },
          { label: "Versi", value: `v${q.version}` },
          { label: "Total Penawaran", value: fmtRp(q.totalAmount) },
          { label: "Kesesuaian", value: `${q.compliancePercent}%` },
          { label: "Status", value: q.status },
        ],
        actionLabel:
          q.status === "ACCEPTED"
            ? "Buka Order & Dana Escrow"
            : "Buka Penawaran Saya",
        actionHref: q.status === "ACCEPTED" ? "/umkm/order" : "/umkm/penawaran",
        createdAt: q.updatedAt.toISOString(),
      });
    }

    // 3. Sampel
    for (const s of samples) {
      items.push({
        id: `smp:${s.id}:${s.status}`,
        subject: `Pembaruan Sampel (${s.status}) — ${s.rfq.rfqNumber}`,
        sender: s.rfq.industryOrg.name,
        recipient: recipientName,
        category: "SAMPEL",
        statusTag:
          s.status === "APPROVED"
            ? "SUCCESS"
            : s.status === "REQUESTED"
              ? "ACTION"
              : s.status === "REJECTED"
                ? "WARNING"
                : "INFO",
        preview:
          s.status === "REQUESTED"
            ? "Industri meminta pengiriman sampel pra-produksi."
            : (s.decisionNote ?? `Status sampel: ${s.status}`),
        body:
          s.status === "REQUESTED"
            ? `${s.rfq.industryOrg.name} meminta sampel pra-produksi untuk ${s.rfq.title}. Silakan catat nomor resi pengiriman di halaman Sampel.`
            : `Keputusan terbaru untuk sampel ${s.rfq.rfqNumber}: ${s.status}.${s.decisionNote ? ` Catatan: "${s.decisionNote}"` : ""}`,
        rows: [
          { label: "Nomor RFQ", value: s.rfq.rfqNumber },
          ...(s.rfqLot
            ? [{ label: "Lot", value: `Lot ${s.rfqLot.name}` }]
            : []),
          { label: "Status Sampel", value: s.status },
          ...(s.trackingNumber
            ? [{ label: "No. Resi", value: s.trackingNumber }]
            : []),
        ],
        imageUrl: s.documentationUrl,
        actionLabel: "Buka Menu Sampel",
        actionHref: "/umkm/sampel",
        createdAt: s.updatedAt.toISOString(),
      });
    }

    // 4. Order & Escrow
    for (const o of orders) {
      items.push({
        id: `ord:${o.id}:${o.status}:${o.escrowStatus}`,
        subject: `Order ${o.orderNumber} — ${o.status} (Escrow: ${o.escrowStatus})`,
        sender: "Sistem Escrow RantaiNaik",
        recipient: recipientName,
        category:
          o.escrowStatus === "FUNDED" ||
          o.escrowStatus === "PARTIALLY_RELEASED" ||
          o.escrowStatus === "RELEASED"
            ? "ESCROW"
            : "ORDER",
        statusTag:
          o.status === "COMPLETED" || o.escrowStatus === "RELEASED"
            ? "SUCCESS"
            : o.status === "CANCELLED" || o.status === "FAILED"
              ? "WARNING"
              : "INFO",
        preview: `Kontrak ${fmtRp(o.totalAmount)} · Saldo tertahan ${fmtRp(o.escrowAccount?.balance ?? 0)}`,
        body: `Status terbaru untuk pesanan ${o.orderNumber} (${o.rfq.title}) dari ${o.rfq.industryOrg.name}. Dana escrow dikelola aman dan dirilis bertahap sesuai milestone produksi dan hasil QC.`,
        rows: [
          { label: "Nomor PO", value: o.orderNumber },
          { label: "Nomor RFQ", value: o.rfq.rfqNumber },
          { label: "Status Order", value: o.status },
          { label: "Status Escrow", value: o.escrowStatus },
          { label: "Total Kontrak", value: fmtRp(o.totalAmount) },
          {
            label: "Saldo Tertahan",
            value: fmtRp(o.escrowAccount?.balance ?? 0),
          },
        ],
        actionLabel: "Buka Order & Dana Escrow",
        actionHref: "/umkm/order",
        createdAt: o.updatedAt.toISOString(),
      });
    }

    // 5. Rekening Pencairan
    if (payoutAccount) {
      items.push({
        id: `payout:${payoutAccount.id}:${payoutAccount.updatedAt.toISOString()}`,
        subject: "Rekening Pencairan Dana Diperbarui",
        sender: "Sistem RantaiNaik",
        recipient: recipientName,
        category: "AKUN",
        statusTag: "SUCCESS",
        preview: `${payoutAccount.bank} ••••${payoutAccount.accountNumber.slice(-4)} a.n. ${payoutAccount.ownerName}`,
        body: "Data rekening pencairan dana escrow Anda telah tersimpan dan akan digunakan untuk pencairan dana tahap 1 (30%) maupun tahap 2 (70%).",
        rows: [
          { label: "Bank", value: payoutAccount.bank },
          { label: "Nomor Rekening", value: payoutAccount.accountNumber },
          { label: "Atas Nama", value: payoutAccount.ownerName },
        ],
        actionLabel: "Cek Rekening di Dana & Escrow",
        actionHref: "/umkm/order",
        createdAt: payoutAccount.updatedAt.toISOString(),
      });
    }

    // 6. Verifikasi Dokumen
    for (const d of docs) {
      items.push({
        id: `doc:${d.id}:${d.status}`,
        subject: `Dokumen ${d.type}: ${d.status}`,
        sender: "Admin Platform RantaiNaik",
        recipient: recipientName,
        category: "AKUN",
        statusTag:
          d.status === "VERIFIED"
            ? "SUCCESS"
            : d.status === "REJECTED"
              ? "WARNING"
              : "INFO",
        preview: d.rejectionReason ?? `Status verifikasi dokumen ${d.fileName}`,
        body:
          d.status === "VERIFIED"
            ? `Dokumen ${d.type} (${d.fileName}) telah disetujui oleh Admin.`
            : d.status === "REJECTED"
              ? `Dokumen ${d.type} ditolak. Alasan: "${d.rejectionReason || "Perlu diperbaiki"}". Silakan unggah ulang.`
              : `Dokumen ${d.type} (${d.fileName}) sedang menunggu peninjauan Admin.`,
        rows: [
          { label: "Jenis Dokumen", value: d.type },
          { label: "Nama File", value: d.fileName },
          { label: "Status", value: d.status },
        ],
        actionLabel: "Buka Profil & Dokumen",
        actionHref: "/umkm/profil",
        createdAt: d.updatedAt.toISOString(),
      });
    }

    // 7. Ulasan (terkirim & diterima)
    for (const rev of reviews) {
      const isMine = rev.reviewerOrgId === organizationId;
      items.push({
        id: `umkm-rev:${rev.id}`,
        subject: isMine
          ? `Ulasan Terkirim untuk ${rev.revieweeOrg.name} (${rev.order.orderNumber})`
          : `Ulasan Baru Diterima dari ${rev.reviewerOrg.name} (${rev.order.orderNumber})`,
        sender: isMine ? "Sistem RantaiNaik" : rev.reviewerOrg.name,
        recipient: recipientName,
        category: "ULASAN",
        statusTag: isMine ? "SUCCESS" : "INFO",
        preview: `Rating ${rev.rating}/5${rev.comment ? ` · "${rev.comment}"` : ""}`,
        body: isMine
          ? `Ulasan Anda untuk ${rev.revieweeOrg.name} pada order ${rev.order.orderNumber} berhasil tersimpan permanen dan ikut memperbarui reputasi pembeli.`
          : `${rev.reviewerOrg.name} telah memberikan ulasan untuk order ${rev.order.orderNumber}. Nilai ini bersifat final dan tercatat di rekam jejak Anda.`,
        rows: [
          { label: "Nomor PO", value: rev.order.orderNumber },
          {
            label: "Rating",
            value: `${"★".repeat(rev.rating)} (${rev.rating}/5)`,
          },
          ...(rev.comment ? [{ label: "Komentar", value: rev.comment }] : []),
        ],
        actionLabel: "Lihat di Order & Dana Escrow",
        actionHref: "/umkm/order",
        createdAt: rev.createdAt.toISOString(),
      });
    }

    // 8. Hasil Pemeriksaan QC
    for (const qc of qcRecords) {
      items.push({
        id: `umkm-qc:${qc.id}`,
        subject: `Hasil QC ${qc.result} — ${qc.order.orderNumber}`,
        sender: qc.order.rfq.industryOrg.name,
        recipient: recipientName,
        category: "QC",
        statusTag:
          qc.result === "PASSED"
            ? "SUCCESS"
            : qc.result === "FAILED"
              ? "WARNING"
              : "INFO",
        preview: qc.note ?? `Pemeriksaan QC selesai dengan hasil ${qc.result}.`,
        body: `${qc.order.rfq.industryOrg.name} telah menyimpan hasil pemeriksaan QC (${qc.isReinspection ? "QC Ulang" : "Pemeriksaan Awal"}) untuk order ${qc.order.orderNumber}.`,
        rows: [
          { label: "Nomor PO", value: qc.order.orderNumber },
          { label: "Hasil QC", value: qc.result },
          ...(qc.note ? [{ label: "Catatan QC", value: qc.note }] : []),
        ],
        actionLabel: "Buka Order & Dana Escrow",
        actionHref: "/umkm/order",
        createdAt: qc.createdAt.toISOString(),
      });
    }

    // 9. Sengketa
    for (const d of disputes) {
      items.push({
        id: `umkm-dsp:${d.id}:${d.status}`,
        subject: `Sengketa ${d.status} — ${d.order.orderNumber}`,
        sender: "Mediasi Admin RantaiNaik",
        recipient: recipientName,
        category: "SENGKETA",
        statusTag: d.status === "RESOLVED" ? "SUCCESS" : "WARNING",
        preview: `Alasan: ${d.reason} · Dana dibekukan ${fmtRp(d.frozenAmount)}`,
        body: `Pembaruan status sengketa untuk order ${d.order.orderNumber}: ${d.status}.`,
        rows: [
          { label: "Nomor PO", value: d.order.orderNumber },
          { label: "Alasan", value: d.reason },
          { label: "Dana Dibekukan", value: fmtRp(d.frozenAmount) },
          { label: "Status", value: d.status },
        ],
        actionLabel: "Buka Pusat Sengketa",
        actionHref: "/umkm/sengketa",
        createdAt: d.updatedAt.toISOString(),
      });
    }

    // 10. Tiket Laporan Bug
    for (const br of bugReports) {
      items.push({
        id: `umkm-bug:${br.id}:${br.status}`,
        subject: `Tiket Bug ${br.ticketNumber}: ${br.status}`,
        sender: br.adminNote
          ? "Admin Platform RantaiNaik"
          : "Sistem RantaiNaik",
        recipient: recipientName,
        category: "TIKET",
        statusTag:
          br.status === "RESOLVED" || br.status === "CLOSED"
            ? "SUCCESS"
            : "INFO",
        preview: br.adminNote ?? br.title,
        body: br.adminNote
          ? `Admin telah menanggapi tiket bug ${br.ticketNumber} (${br.title}): "${br.adminNote}".`
          : `Tiket laporan bug ${br.ticketNumber} (${br.title}) berhasil diterima dan sedang menunggu peninjauan Admin.`,
        rows: [
          { label: "Nomor Tiket", value: br.ticketNumber },
          { label: "Fitur", value: br.feature },
          { label: "Dampak", value: br.severity },
          { label: "Status", value: br.status },
        ],
        actionLabel: "Buka Pusat Bantuan & Tiket",
        actionHref: "/umkm/bantuan",
        createdAt: br.updatedAt.toISOString(),
      });
    }

    // 11. Log Progres Milestone
    for (const ms of milestones) {
      const isReturnStage =
        ms.stage === "RETUR_DARI_INDUSTRI" || ms.stage === "RETUR_PERBAIKAN";
      const displayStatus =
        ms.status === "RELEASED"
          ? "RELEASED"
          : ms.status === "QC"
            ? ms.stage === "SIAP_KIRIM" || ms.stage === "KIRIM_PERBAIKAN"
              ? ms.evidenceNote?.includes("Sudah terkirim")
                ? "COMPLETE"
                : "READY"
              : "COMPLETE"
            : ms.status;
      items.push({
        id: `umkm-ms:${ms.id}:${ms.status}:${ms.updatedAt.toISOString()}`,
        subject: `Milestone ${ms.stage} → ${displayStatus} (${ms.order.orderNumber})`,
        sender: isReturnStage
          ? ms.order.rfq.industryOrg.name
          : "Sistem Produksi RantaiNaik",
        recipient: recipientName,
        category: "MILESTONE",
        statusTag:
          displayStatus === "COMPLETE" || displayStatus === "RELEASED"
            ? "SUCCESS"
            : displayStatus === "READY"
              ? "ACTION"
              : "INFO",
        preview:
          ms.evidenceNote ??
          `Status tahap ${ms.stage} diperbarui menjadi ${displayStatus}.`,
        body: `Status tahapan ${ms.stage} pada order ${ms.order.orderNumber} diperbarui menjadi ${displayStatus}.${ms.evidenceNote ? ` Keterangan: ${ms.evidenceNote}` : ""}`,
        rows: [
          { label: "Nomor PO", value: ms.order.orderNumber },
          { label: "Tahapan", value: ms.stage },
          { label: "Status", value: displayStatus },
          ...(ms.evidenceNote
            ? [{ label: "Keterangan / Resi", value: ms.evidenceNote }]
            : []),
        ],
        actionLabel: "Buka Order & Dana Escrow",
        actionHref: "/umkm/order",
        createdAt: ms.updatedAt.toISOString(),
      });
    }

    for (const lo of lotOffers) {
      const d =
        lo.details && typeof lo.details === "object"
          ? (lo.details as Record<string, unknown>)
          : null;
      if (!d || d.umkmOrgId !== organizationId) continue;
      const rfqNumber = String(d.rfqNumber ?? "");
      const lotName = String(d.lotName ?? "");
      const qtyTotal = Number(d.qtyTotal ?? 0);
      const industryOrgName = String(d.industryOrgName ?? "Pembeli Industri");
      const note = typeof d.note === "string" ? d.note : null;
      items.push({
        id: `lot-offer:${lo.id}`,
        subject: `Tawaran Lot ${lotName} (${rfqNumber})`,
        sender: industryOrgName,
        recipient: recipientName,
        category: "UNDANGAN",
        statusTag: "ACTION",
        preview:
          note ??
          `${industryOrgName} menawarkan Lot ${lotName} (${qtyTotal} pcs) pada ${rfqNumber}.`,
        body: `${industryOrgName} merekomendasikan organisasi Anda untuk mengambil Lot ${lotName} (${qtyTotal.toLocaleString("id-ID")} pcs) yang masih terbuka pada pengadaan ${String(d.rfqTitle ?? rfqNumber)}.${note ? ` Catatan pembeli: "${note}"` : ""} Silakan buka formulir penawaran untuk mengonfirmasi harga, kapasitas, dan lead time Anda.`,
        rows: [
          { label: "Nomor RFQ", value: rfqNumber },
          {
            label: "Lot Ditawarkan",
            value: `Lot ${lotName} (${qtyTotal} pcs)`,
          },
          { label: "Dari Pembeli", value: industryOrgName },
        ],
        actionLabel: `Ajukan Penawaran Lot ${lotName}`,
        actionHref: `/umkm/rfq/${rfqNumber}/penawaran`,
        createdAt: lo.createdAt.toISOString(),
      });
    }
  } else if (role === "INDUSTRY" && organizationId) {
    const [
      quotations,
      invitations,
      samples,
      orders,
      disputes,
      reviews,
      qcRecords,
      addendums,
      bugReports,
      milestones,
      lotOffers,
    ] = await Promise.all([
      db.quotation.findMany({
        where: {
          rfq: { industryOrgId: organizationId },
          status: { not: "DRAFT" },
        },
        include: {
          rfq: { select: { id: true, rfqNumber: true, title: true } },
          umkmOrg: { select: { name: true, city: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 20,
      }),
      db.rfqInvitation.findMany({
        where: { rfq: { industryOrgId: organizationId } },
        include: {
          rfq: { select: { id: true, rfqNumber: true, title: true } },
          umkmOrg: { select: { name: true, city: true } },
        },
        orderBy: { invitedAt: "desc" },
        take: 15,
      }),
      db.sampleRequest.findMany({
        where: { rfq: { industryOrgId: organizationId } },
        include: {
          rfq: { select: { rfqNumber: true, title: true } },
          quotation: {
            include: { umkmOrg: { select: { name: true } } },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 15,
      }),
      db.order.findMany({
        where: { rfq: { industryOrgId: organizationId } },
        include: {
          rfq: { select: { rfqNumber: true, title: true } },
          umkmOrg: { select: { name: true } },
          escrowAccount: { select: { balance: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 15,
      }),
      db.dispute.findMany({
        where: { order: { rfq: { industryOrgId: organizationId } } },
        include: { order: { select: { id: true, orderNumber: true } } },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
      db.review.findMany({
        where: {
          OR: [
            { reviewerOrgId: organizationId },
            { revieweeOrgId: organizationId },
          ],
        },
        include: {
          order: { select: { id: true, orderNumber: true } },
          reviewerOrg: { select: { name: true } },
          revieweeOrg: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      db.qcRecord.findMany({
        where: { order: { rfq: { industryOrgId: organizationId } } },
        include: {
          order: { select: { id: true, orderNumber: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
      db.rfqAddendum.findMany({
        where: { rfq: { industryOrgId: organizationId } },
        include: {
          rfq: { select: { id: true, rfqNumber: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      db.bugReport.findMany({
        where: { reporterOrgId: organizationId },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
      db.orderMilestone.findMany({
        where: {
          order: { rfq: { industryOrgId: organizationId } },
          status: { not: "PENDING" },
        },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              umkmOrg: { select: { name: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 25,
      }),
      db.auditLog.findMany({
        where: { entity: "RFQ_LOT", action: "OPEN_LOT_OFFERED" },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    for (const q of quotations) {
      items.push({
        id: `ind-quo:${q.id}:${q.status}:${q.version}`,
        subject: `Penawaran ${q.status} dari ${q.umkmOrg.name} (${q.rfq.rfqNumber})`,
        sender: q.umkmOrg.name,
        recipient: recipientName,
        category: "PENAWARAN",
        statusTag:
          q.status === "SUBMITTED" || q.status === "RESUBMITTED"
            ? "ACTION"
            : q.status === "ACCEPTED"
              ? "SUCCESS"
              : "INFO",
        preview: `Total ${fmtRp(q.totalAmount)} · Versi v${q.version} · Kesesuaian ${q.compliancePercent}%`,
        body: `${q.umkmOrg.name} (${q.umkmOrg.city}) memperbarui penawaran untuk ${q.rfq.title} (${q.rfq.rfqNumber}).`,
        rows: [
          { label: "Nomor RFQ", value: q.rfq.rfqNumber },
          { label: "Mitra UMKM", value: q.umkmOrg.name },
          { label: "Versi", value: `v${q.version}` },
          { label: "Total Penawaran", value: fmtRp(q.totalAmount) },
          { label: "Lead Time", value: `${q.leadTimeDays} hari` },
          { label: "Status", value: q.status },
        ],
        actionLabel: "Buka Evaluasi Penawaran",
        actionHref: `/industri/penawaran?rfq=${q.rfq.rfqNumber}`,
        createdAt: q.updatedAt.toISOString(),
      });
    }

    for (const inv of invitations) {
      items.push({
        id: `ind-inv:${inv.id}`,
        subject: `Undangan Terkirim ke ${inv.umkmOrg.name} (${inv.rfq.rfqNumber})`,
        sender: "Sistem RantaiNaik",
        recipient: recipientName,
        category: "UNDANGAN",
        statusTag: "INFO",
        preview: `Undangan resmi untuk ${inv.rfq.title} telah terkirim.`,
        body: `Undangan RFQ ${inv.rfq.rfqNumber} telah dikirim ke ${inv.umkmOrg.name} (${inv.umkmOrg.city}) dan muncul di kotak masuk notifikasi mitra tersebut.`,
        rows: [
          { label: "Nomor RFQ", value: inv.rfq.rfqNumber },
          { label: "Mitra Diundang", value: inv.umkmOrg.name },
          { label: "Kota", value: inv.umkmOrg.city },
        ],
        actionLabel: "Lihat Detail RFQ",
        actionHref: `/industri/rfq/${inv.rfq.id}`,
        createdAt: inv.invitedAt.toISOString(),
      });
    }

    for (const s of samples) {
      items.push({
        id: `ind-smp:${s.id}:${s.status}`,
        subject: `Sampel ${s.status} — ${s.quotation.umkmOrg.name} (${s.rfq.rfqNumber})`,
        sender: s.quotation.umkmOrg.name,
        recipient: recipientName,
        category: "SAMPEL",
        statusTag:
          s.status === "SUBMITTED"
            ? "ACTION"
            : s.status === "APPROVED"
              ? "SUCCESS"
              : "INFO",
        preview: s.trackingNumber
          ? `Resi pengiriman: ${s.trackingNumber}`
          : `Status sampel: ${s.status}`,
        body:
          s.status === "SUBMITTED"
            ? `${s.quotation.umkmOrg.name} telah mengirimkan sampel untuk ${s.rfq.title}. Silakan periksa dan beri penilaian.`
            : `Status terbaru sampel untuk ${s.rfq.rfqNumber}: ${s.status}.`,
        rows: [
          { label: "Nomor RFQ", value: s.rfq.rfqNumber },
          { label: "UMKM", value: s.quotation.umkmOrg.name },
          { label: "Status", value: s.status },
          ...(s.trackingNumber
            ? [{ label: "No. Resi", value: s.trackingNumber }]
            : []),
        ],
        imageUrl: s.documentationUrl,
        actionLabel: "Tinjau Sampel",
        actionHref: "/industri/sampel",
        createdAt: s.updatedAt.toISOString(),
      });
    }

    for (const o of orders) {
      items.push({
        id: `ind-ord:${o.id}:${o.status}:${o.escrowStatus}`,
        subject: `PO ${o.orderNumber} — ${o.status} (Escrow: ${o.escrowStatus})`,
        sender: "Sistem Escrow RantaiNaik",
        recipient: recipientName,
        category: "ORDER",
        statusTag:
          o.status === "COMPLETED"
            ? "SUCCESS"
            : o.status === "AWAITING_FUNDING" || o.status === "SHIPPED"
              ? "ACTION"
              : "INFO",
        preview: `Mitra: ${o.umkmOrg.name} · Kontrak ${fmtRp(o.totalAmount)}`,
        body: `Pembaruan status untuk order ${o.orderNumber} (${o.rfq.title}) bersama ${o.umkmOrg.name}.`,
        rows: [
          { label: "Nomor PO", value: o.orderNumber },
          { label: "Mitra UMKM", value: o.umkmOrg.name },
          { label: "Status Order", value: o.status },
          { label: "Status Escrow", value: o.escrowStatus },
          { label: "Total Kontrak", value: fmtRp(o.totalAmount) },
          {
            label: "Saldo Tertahan",
            value: fmtRp(o.escrowAccount?.balance ?? 0),
          },
        ],
        actionLabel: "Buka Rincian PO",
        actionHref: `/industri/order/${o.id}`,
        createdAt: o.updatedAt.toISOString(),
      });
    }

    for (const d of disputes) {
      items.push({
        id: `ind-dsp:${d.id}:${d.status}`,
        subject: `Sengketa ${d.status} — ${d.order.orderNumber}`,
        sender: "Mediasi Admin RantaiNaik",
        recipient: recipientName,
        category: "SENGKETA",
        statusTag: d.status === "RESOLVED" ? "SUCCESS" : "WARNING",
        preview: `Alasan: ${d.reason} · Dana dibekukan ${fmtRp(d.frozenAmount)}`,
        body: `Status sengketa untuk order ${d.order.orderNumber} saat ini adalah ${d.status}.`,
        rows: [
          { label: "Nomor PO", value: d.order.orderNumber },
          { label: "Alasan", value: d.reason },
          { label: "Dana Dibekukan", value: fmtRp(d.frozenAmount) },
          { label: "Status", value: d.status },
        ],
        actionLabel: "Buka Pusat Sengketa",
        actionHref: "/industri/sengketa",
        createdAt: d.updatedAt.toISOString(),
      });
    }

    for (const rev of reviews) {
      const isMine = rev.reviewerOrgId === organizationId;
      items.push({
        id: `ind-rev:${rev.id}`,
        subject: isMine
          ? `Ulasan Terkirim untuk ${rev.revieweeOrg.name} (${rev.order.orderNumber})`
          : `Ulasan Baru Diterima dari ${rev.reviewerOrg.name} (${rev.order.orderNumber})`,
        sender: isMine ? "Sistem RantaiNaik" : rev.reviewerOrg.name,
        recipient: recipientName,
        category: "ULASAN",
        statusTag: isMine ? "SUCCESS" : "INFO",
        preview: `Rating ${rev.rating}/5${rev.comment ? ` · "${rev.comment}"` : ""}`,
        body: isMine
          ? `Ulasan Anda untuk ${rev.revieweeOrg.name} pada order ${rev.order.orderNumber} telah tercatat permanen sebagai bukti pengiriman ulasan.`
          : `${rev.reviewerOrg.name} telah memberikan ulasan untuk order ${rev.order.orderNumber} yang langsung tampil pada Rekam Jejak Pembeli.`,
        rows: [
          { label: "Nomor PO", value: rev.order.orderNumber },
          {
            label: "Rating",
            value: `${"★".repeat(rev.rating)} (${rev.rating}/5)`,
          },
          ...(rev.comment ? [{ label: "Komentar", value: rev.comment }] : []),
        ],
        actionLabel: "Lihat di Rincian PO",
        actionHref: `/industri/order/${rev.order.id}`,
        createdAt: rev.createdAt.toISOString(),
      });
    }

    for (const qc of qcRecords) {
      items.push({
        id: `ind-qc:${qc.id}`,
        subject: `Log QC Tersimpan (${qc.result}) — ${qc.order.orderNumber}`,
        sender: "Sistem QC RantaiNaik",
        recipient: recipientName,
        category: "QC",
        statusTag:
          qc.result === "PASSED"
            ? "SUCCESS"
            : qc.result === "FAILED"
              ? "WARNING"
              : "INFO",
        preview: qc.note ?? `Hasil ${qc.result} telah dicatat pada order.`,
        body: `Hasil pemeriksaan QC (${qc.isReinspection ? "QC Ulang" : "Pemeriksaan Awal"}) untuk order ${qc.order.orderNumber} berhasil disimpan.`,
        rows: [
          { label: "Nomor PO", value: qc.order.orderNumber },
          { label: "Hasil QC", value: qc.result },
          ...(qc.note ? [{ label: "Catatan QC", value: qc.note }] : []),
        ],
        actionLabel: "Buka Rincian PO",
        actionHref: `/industri/order/${qc.order.id}`,
        createdAt: qc.createdAt.toISOString(),
      });
    }

    for (const add of addendums) {
      items.push({
        id: `ind-add:${add.id}`,
        subject: `Addendum #${add.addendumNumber} Diterbitkan — ${add.rfq.rfqNumber}`,
        sender: "Sistem RantaiNaik",
        recipient: recipientName,
        category: "ADDENDUM",
        statusTag: "INFO",
        preview: add.summary,
        body: `Addendum resmi #${add.addendumNumber} pada ${add.rfq.title} (${add.rfq.rfqNumber}) berhasil diterbitkan.`,
        rows: [
          { label: "Nomor RFQ", value: add.rfq.rfqNumber },
          { label: "Addendum", value: `#${add.addendumNumber}` },
          { label: "Ringkasan", value: add.summary },
        ],
        actionLabel: "Lihat Detail RFQ",
        actionHref: `/industri/rfq/${add.rfq.id}`,
        createdAt: add.createdAt.toISOString(),
      });
    }

    for (const br of bugReports) {
      items.push({
        id: `ind-bug:${br.id}:${br.status}`,
        subject: `Tiket Bug ${br.ticketNumber}: ${br.status}`,
        sender: br.adminNote
          ? "Admin Platform RantaiNaik"
          : "Sistem RantaiNaik",
        recipient: recipientName,
        category: "TIKET",
        statusTag:
          br.status === "RESOLVED" || br.status === "CLOSED"
            ? "SUCCESS"
            : "INFO",
        preview: br.adminNote ?? br.title,
        body: br.adminNote
          ? `Admin telah menanggapi tiket bug ${br.ticketNumber} (${br.title}): "${br.adminNote}".`
          : `Tiket laporan bug ${br.ticketNumber} (${br.title}) berhasil diterima dan sedang menunggu peninjauan Admin.`,
        rows: [
          { label: "Nomor Tiket", value: br.ticketNumber },
          { label: "Fitur", value: br.feature },
          { label: "Dampak", value: br.severity },
          { label: "Status", value: br.status },
        ],
        actionLabel: "Buka Pusat Bantuan & Tiket",
        actionHref: "/industri/bantuan",
        createdAt: br.updatedAt.toISOString(),
      });
    }

    for (const ms of milestones) {
      const isReturnStage =
        ms.stage === "RETUR_DARI_INDUSTRI" || ms.stage === "RETUR_PERBAIKAN";
      const displayStatus =
        ms.status === "RELEASED"
          ? "RELEASED"
          : ms.status === "QC"
            ? ms.stage === "SIAP_KIRIM" || ms.stage === "KIRIM_PERBAIKAN"
              ? ms.evidenceNote?.includes("Sudah terkirim")
                ? "COMPLETE"
                : "READY"
              : "COMPLETE"
            : ms.status;
      items.push({
        id: `ind-ms:${ms.id}:${ms.status}:${ms.updatedAt.toISOString()}`,
        subject: `Milestone ${ms.stage} → ${displayStatus} (${ms.order.orderNumber})`,
        sender: isReturnStage
          ? "Sistem Retur RantaiNaik"
          : ms.order.umkmOrg.name,
        recipient: recipientName,
        category: "MILESTONE",
        statusTag:
          displayStatus === "COMPLETE" || displayStatus === "RELEASED"
            ? "SUCCESS"
            : displayStatus === "READY"
              ? "ACTION"
              : "INFO",
        preview:
          ms.evidenceNote ??
          `Status tahap ${ms.stage} diperbarui menjadi ${displayStatus}.`,
        body: `Status tahapan ${ms.stage} pada order ${ms.order.orderNumber} diperbarui menjadi ${displayStatus}.${ms.evidenceNote ? ` Keterangan: ${ms.evidenceNote}` : ""}`,
        rows: [
          { label: "Nomor PO", value: ms.order.orderNumber },
          { label: "Tahapan", value: ms.stage },
          { label: "Status", value: displayStatus },
          ...(ms.evidenceNote
            ? [{ label: "Keterangan / Resi", value: ms.evidenceNote }]
            : []),
        ],
        actionLabel: "Buka Rincian PO",
        actionHref: `/industri/order/${ms.order.id}`,
        createdAt: ms.updatedAt.toISOString(),
      });
    }

    for (const lo of lotOffers) {
      const d =
        lo.details && typeof lo.details === "object"
          ? (lo.details as Record<string, unknown>)
          : null;
      if (!d || d.industryOrgId !== organizationId) continue;
      const rfqNumber = String(d.rfqNumber ?? "");
      const lotName = String(d.lotName ?? "");
      const umkmOrgName = String(d.umkmOrgName ?? "Mitra UMKM");
      items.push({
        id: `ind-lot-offer:${lo.id}`,
        subject: `Tawaran Lot ${lotName} Terkirim ke ${umkmOrgName} (${rfqNumber})`,
        sender: "Sistem RantaiNaik",
        recipient: recipientName,
        category: "UNDANGAN",
        statusTag: "INFO",
        preview: `Rekomendasi Lot ${lotName} telah dikirim ke ${umkmOrgName}.`,
        body: `Anda telah mengirimkan tawaran resmi untuk mengerjakan Lot ${lotName} (${Number(d.qtyTotal ?? 0).toLocaleString("id-ID")} pcs) pada ${rfqNumber} kepada ${umkmOrgName}.`,
        rows: [
          { label: "Nomor RFQ", value: rfqNumber },
          { label: "Lot", value: `Lot ${lotName}` },
          { label: "Mitra Tujuan", value: umkmOrgName },
        ],
        actionLabel: "Buka Evaluasi Penawaran",
        actionHref: `/industri/penawaran?rfq=${rfqNumber}`,
        createdAt: lo.createdAt.toISOString(),
      });
    }
  } else if (role === "ADMIN") {
    const [pendingDocs, openDisputes, latestLedger, latestReviews, latestBugs] =
      await Promise.all([
        db.document.findMany({
          where: { status: "PENDING" },
          include: { organization: { select: { name: true, type: true } } },
          orderBy: { createdAt: "desc" },
          take: 15,
        }),
        db.dispute.findMany({
          where: { status: { not: "RESOLVED" } },
          include: {
            order: {
              select: {
                orderNumber: true,
                umkmOrg: { select: { name: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 15,
        }),
        db.escrowLedgerEntry.findMany({
          where: { type: { not: "HOLD" } },
          orderBy: { createdAt: "desc" },
          take: 10,
          include: {
            escrowAccount: {
              include: { order: { select: { orderNumber: true } } },
            },
          },
        }),
        db.review.findMany({
          orderBy: { createdAt: "desc" },
          take: 10,
          include: {
            order: { select: { orderNumber: true } },
            reviewerOrg: { select: { name: true } },
            revieweeOrg: { select: { name: true } },
          },
        }),
        db.bugReport.findMany({
          orderBy: { createdAt: "desc" },
          take: 10,
        }),
      ]);

    for (const doc of pendingDocs) {
      items.push({
        id: `adm-doc:${doc.id}`,
        subject: `Verifikasi Menunggu: ${doc.organization.name} (${doc.type})`,
        sender: doc.organization.name,
        recipient: "Admin Platform",
        category: "AKUN",
        statusTag: "ACTION",
        preview: `Dokumen ${doc.fileName} menunggu peninjauan.`,
        body: `${doc.organization.name} (${doc.organization.type}) mengunggah dokumen ${doc.type} untuk verifikasi akun.`,
        rows: [
          { label: "Organisasi", value: doc.organization.name },
          { label: "Peran", value: doc.organization.type },
          { label: "Dokumen", value: doc.type },
          { label: "File", value: doc.fileName },
        ],
        actionLabel: "Buka Verifikasi Admin",
        actionHref: "/admin/verifikasi",
        createdAt: doc.createdAt.toISOString(),
      });
    }

    for (const d of openDisputes) {
      items.push({
        id: `adm-dsp:${d.id}`,
        subject: `Sengketa Perlu Mediasi: ${d.order.orderNumber}`,
        sender: d.order.umkmOrg.name,
        recipient: "Admin Platform",
        category: "SENGKETA",
        statusTag: "ACTION",
        preview: `Dana dibekukan ${fmtRp(d.frozenAmount)} · Alasan: ${d.reason}`,
        body: `Terdapat sengketa aktif yang memerlukan peninjauan bukti dan keputusan admin.`,
        rows: [
          { label: "Nomor PO", value: d.order.orderNumber },
          { label: "Alasan", value: d.reason },
          { label: "Dana Dibekukan", value: fmtRp(d.frozenAmount) },
          { label: "Status", value: d.status },
        ],
        actionLabel: "Buka Mediasi Sengketa",
        actionHref: "/admin/sengketa",
        createdAt: d.createdAt.toISOString(),
      });
    }

    for (const entry of latestLedger) {
      items.push({
        id: `adm-ldg:${entry.id}`,
        subject: `Mutasi Escrow ${entry.type}: ${entry.escrowAccount.order.orderNumber}`,
        sender: "Sistem Escrow RantaiNaik",
        recipient: "Admin Platform",
        category: "ESCROW",
        statusTag:
          entry.type === "FUND_IN" || entry.type === "FEE" ? "SUCCESS" : "INFO",
        preview: `Nominal ${fmtRp(entry.amount)} · Saldo akhir ${fmtRp(entry.balanceAfter)}`,
        body: `Tercatat mutasi baru pada buku besar escrow append-only.`,
        rows: [
          { label: "Nomor PO", value: entry.escrowAccount.order.orderNumber },
          { label: "Jenis Mutasi", value: entry.type },
          { label: "Nominal", value: fmtRp(entry.amount) },
          { label: "Saldo Akhir", value: fmtRp(entry.balanceAfter) },
          { label: "Idempotency Key", value: entry.idempotencyKey },
        ],
        actionLabel: "Buka Ledger Escrow",
        actionHref: "/admin/ledger",
        createdAt: entry.createdAt.toISOString(),
      });
    }

    for (const rev of latestReviews) {
      items.push({
        id: `adm-rev:${rev.id}`,
        subject: `Ulasan Baru: ${rev.reviewerOrg.name} → ${rev.revieweeOrg.name}`,
        sender: rev.reviewerOrg.name,
        recipient: "Admin Platform",
        category: "ULASAN",
        statusTag: "INFO",
        preview: `${rev.order.orderNumber} · Rating ${rev.rating}/5`,
        body: `Tercatat ulasan dua arah baru pada order ${rev.order.orderNumber}.`,
        rows: [
          { label: "Nomor PO", value: rev.order.orderNumber },
          { label: "Pengulas", value: rev.reviewerOrg.name },
          { label: "Yang Diulas", value: rev.revieweeOrg.name },
          {
            label: "Rating",
            value: `${"★".repeat(rev.rating)} (${rev.rating}/5)`,
          },
          ...(rev.comment ? [{ label: "Komentar", value: rev.comment }] : []),
        ],
        actionLabel: "Buka Audit Log Sistem",
        actionHref: "/admin/audit",
        createdAt: rev.createdAt.toISOString(),
      });
    }

    for (const br of latestBugs) {
      items.push({
        id: `adm-bug:${br.id}:${br.status}`,
        subject: `Tiket Bug (${br.severity}): ${br.title}`,
        sender: `${br.reporterEmail} (${br.reporterRole})`,
        recipient: "Admin Platform",
        category: "TIKET",
        statusTag: br.status === "OPEN" ? "ACTION" : "INFO",
        preview: `${br.ticketNumber} · ${br.feature} · ${br.status}`,
        body: `Laporan bug baru dikirim oleh ${br.reporterEmail}. Langkah kejadian: ${br.stepsToReproduce}`,
        rows: [
          { label: "Nomor Tiket", value: br.ticketNumber },
          { label: "Fitur", value: br.feature },
          { label: "Dampak", value: br.severity },
          { label: "Status", value: br.status },
          ...(br.relatedRuleCode
            ? [{ label: "Aturan Terkait", value: br.relatedRuleCode }]
            : []),
        ],
        actionLabel: "Tinjau di Manajemen FAQ & Bug",
        actionHref: "/admin/bantuan",
        createdAt: br.createdAt.toISOString(),
      });
    }
  }

  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
