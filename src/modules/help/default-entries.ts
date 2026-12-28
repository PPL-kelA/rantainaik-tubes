export interface WhatIfItem {
  condition: string;
  cause: string;
  steps: string[];
}

export interface DefaultHelpEntry {
  ruleCode: string;
  title: string;
  category: string;
  roleScope: "UMKM" | "INDUSTRY" | "BOTH";
  summary: string;
  ruleDetail: string;
  steps: string[];
  expectedResult: string;
  whatIfs: WhatIfItem[];
  relatedCodes: string[];
  routeHref?: string;
  sortOrder: number;
}

export const DEFAULT_HELP_ENTRIES: DefaultHelpEntry[] = [
  {
    ruleCode: "BR-01",
    title: "Verifikasi Akun & Dokumen Legalitas Sebelum Bertransaksi",
    category: "Verifikasi & Akun",
    roleScope: "BOTH",
    summary:
      "Hanya akun Industri dan UMKM berstatus VERIFIED yang dapat menerbitkan RFQ, mengirim penawaran, atau mendanai escrow.",
    ruleDetail:
      "Aturan BR-01 memastikan seluruh pelaku pengadaan telah melalui kurasi dokumen legalitas (NIB, NPWP, Izin Usaha, Foto Bengkel/Kantor) oleh Admin Platform sebelum melakukan komitmen finansial maupun tender resmi.",
    steps: [
      "UMKM membuka menu Profil & Portofolio (/umkm/profil), Industri membuka menu Profil & Legalitas (/industri/profil).",
      "Lengkapi identitas perusahaan, alamat operasional, dan kontak PIC.",
      "Unggah berkas wajib (NIB, NPWP, serta dokumen pendukung) sesuai format yang diminta.",
      "Tunggu peninjauan Admin di menu Verifikasi Akun & Dokumen (/admin/verifikasi).",
      "Setelah Admin menekan ACC Verifikasi Akun, status akun berubah menjadi VERIFIED.",
    ],
    expectedResult:
      "Badge akun di sidebar menampilkan ✓ Verified, banner kuning PENDING hilang, tombol 'Kirim Penawaran' (UMKM) dan 'Buat RFQ Baru' (Industri) menjadi aktif.",
    whatIfs: [
      {
        condition: "Tombol 'Kirim Penawaran' berwarna abu-abu / terkunci (BR-01)",
        cause:
          "Status organisasi masih PENDING, REJECTED, atau belum mengunggah dokumen wajib.",
        steps: [
          "Buka menu Profil & Portofolio (/umkm/profil) dan periksa status tiap dokumen.",
          "Jika ada dokumen berstatus REJECTED, baca alasan penolakan lalu unggah ulang dokumen yang valid.",
          "Hubungi Admin (atau laporkan tiket bila dokumen sudah diunggah lebih dari 2x24 jam) untuk proses verifikasi.",
          "Setelah status berubah menjadi VERIFIED, refresh halaman detail RFQ lalu coba klik Kirim Penawaran kembali.",
        ],
      },
      {
        condition: "Tombol 'Buat RFQ Baru' terkunci ('Posting Terkunci (BR-01)')",
        cause: "Akun Industri belum diverifikasi oleh Admin platform.",
        steps: [
          "Buka menu Profil & Legalitas (/industri/profil) dan pastikan NIB/NPWP terunggah.",
          "Tunggu Admin menyetujui akun melalui /admin/verifikasi.",
          "Logout lalu login ulang agar sesi memperbarui status VERIFIED.",
        ],
      },
    ],
    relatedCodes: ["BR-06", "BR-08", "BR-10"],
    routeHref: "/umkm/profil",
    sortOrder: 10,
  },
  {
    ruleCode: "BR-06",
    title: "Masa Berlaku & Kedaluwarsa Dokumen",
    category: "Verifikasi & Akun",
    roleScope: "UMKM",
    summary:
      "Dokumen legalitas atau sertifikasi yang sudah melewati tanggal kedaluwarsa tidak dihitung dalam Readiness Score.",
    ruleDetail:
      "Sistem membandingkan validUntil dokumen terhadap tanggal hari ini. Dokumen yang sudah kedaluwarsa otomatis dianggap tidak aktif pada komponen Legalitas dan Mutu (BR-06).",
    steps: [
      "Buka menu Profil & Portofolio (/umkm/profil) atau Readiness Score (/umkm/readiness).",
      "Periksa kolom tanggal berlaku (validUntil) pada dokumen legalitas dan sertifikasi.",
      "Unggah versi terbaru dokumen yang masa berlakunya masih aktif.",
    ],
    expectedResult:
      "Setelah dokumen baru diverifikasi Admin, skor Readiness otomatis meningkat pada komponen Legalitas/Mutu.",
    whatIfs: [
      {
        condition: "Skor Legalitas / Mutu tiba-tiba turun padahal dokumen pernah diunggah",
        cause: "Salah satu dokumen atau sertifikasi melewati batas tanggal validUntil.",
        steps: [
          "Buka /umkm/readiness dan cek daftar rekomendasi perbaikan.",
          "Perbarui dokumen yang kedaluwarsa di /umkm/profil.",
          "Tunggu verifikasi ulang Admin agar poin dihitung kembali.",
        ],
      },
    ],
    relatedCodes: ["BR-01", "BR-05"],
    routeHref: "/umkm/readiness",
    sortOrder: 20,
  },
  {
    ruleCode: "R-06",
    title: "Visibilitas RFQ: Terbuka vs Undangan",
    category: "RFQ & Addendum",
    roleScope: "BOTH",
    summary:
      "RFQ berstatus TERBUKA dapat dilihat semua UMKM, sedangkan UNDANGAN hanya bisa diakses oleh UMKM yang diundang Industri.",
    ruleDetail:
      "Pembeli Industri dapat memilih visibilitas RFQ. Untuk mode UNDANGAN, sistem menolak akses halaman detail dan pengiriman penawaran dari UMKM yang tidak terdaftar dalam tabel RfqInvitation (R-06).",
    steps: [
      "Industri membuka detail RFQ (/industri/rfq/[id]) dan masuk ke tab 'Kandidat UMKM'.",
      "Periksa peringkat skor kecocokan UMKM lalu klik tombol 'Undang ke RFQ'.",
      "UMKM penerima membuka ikon lonceng (Kotak Masuk Notifikasi) di pojok kiri atas.",
      "Klik email 'Undangan RFQ' lalu tekan 'Lihat Undangan & Ajukan Penawaran →'.",
    ],
    expectedResult:
      "Tombol di sisi Industri berubah menjadi 'Sudah Diundang', dan UMKM langsung menerima notifikasi undangan lengkap dengan rincian RFQ serta akses form penawaran.",
    whatIfs: [
      {
        condition: "Muncul halaman 'Akses Terbatas' saat membuka tautan RFQ",
        cause: "RFQ bersifat UNDANGAN dan akun UMKM Anda belum terdaftar pada daftar undangan.",
        steps: [
          "Periksa kembali kotak masuk notifikasi Anda apakah benar mendapat undangan untuk nomor RFQ tersebut.",
          "Jika ingin mengikuti tender tersebut, pastikan profil kapabilitas dan kota Anda lengkap agar muncul pada daftar rekomendasi Industri.",
          "Untuk tender publik, gunakan halaman Cari RFQ (/umkm/rfq).",
        ],
      },
    ],
    relatedCodes: ["T9", "BR-12"],
    routeHref: "/umkm/rfq",
    sortOrder: 30,
  },
  {
    ruleCode: "BR-13",
    title: "Mode Alokasi RFQ: Tunggal vs Split Award (Per Lot)",
    category: "RFQ & Addendum",
    roleScope: "BOTH",
    summary:
      "RFQ dapat dibagi menjadi 2–4 Lot independen agar beberapa UMKM bisa memenangkan bagian produksi sesuai kapasitasnya.",
    ruleDetail:
      "Pada mode LOT (BR-13), spesifikasi dan standar acuan sama untuk seluruh lot, tetapi tiap lot memiliki kuantitas dan sub-order independen. Kegagalan satu lot tidak memengaruhi escrow atau status lot lainnya.",
    steps: [
      "Industri memilih Mode Alokasi 'LOT' saat membuat RFQ di /industri/rfq/baru dan membagi ukuran ke 2–4 lot.",
      "UMKM membuka form penawaran (/umkm/rfq/[nomor]/penawaran) dan mencentang lot yang ingin ditawar (tidak melebihi batas maxLotsPerUmkm).",
      "Industri membuka /industri/penawaran, meninjau tiap penawaran, lalu menetapkan pemenang lot (WON) atau cadangan (BACKUP).",
      "Setelah minimal 1 lot berstatus WON, Industri klik tombol hijau 'Terbitkan PO & Order'.",
    ],
    expectedResult:
      "Sub-order terpisah terbentuk untuk tiap lot pemenang, dan tombol pada kartu penawaran berubah menjadi 'Lihat Rincian PO →'.",
    whatIfs: [
      {
        condition: "Tidak bisa memilih lebih dari 1 lot saat menawar",
        cause: "RFQ disetel oleh pembeli dengan batas maxLotsPerUmkm = 1.",
        steps: [
          "Periksa keterangan batas maksimal lot pada header detail RFQ.",
          "Batalkan centang lot sebelumnya sebelum memilih lot lain yang paling sesuai dengan kapasitas bengkel Anda.",
        ],
      },
      {
        condition: "Satu lot gagal QC, apakah lot pemenang lain ikut dibatalkan?",
        cause: "Tidak — setiap lot memiliki sub-order dan escrow terpisah.",
        steps: [
          "Industri membuka detail PO khusus lot yang gagal.",
          "Pilih salah satu opsi: 'Terima jumlah parsial', 'Batalkan lot dan refund saldo', atau 'Aktifkan cadangan' bila tersedia.",
        ],
      },
    ],
    relatedCodes: ["7.4.6", "BR-09"],
    routeHref: "/industri/penawaran",
    sortOrder: 40,
  },
  {
    ruleCode: "R-04",
    title: "Addendum Resmi & Konfirmasi Ulang Penawaran (BR-11 & Q-07)",
    category: "RFQ & Addendum",
    roleScope: "BOTH",
    summary:
      "Setiap perubahan spesifikasi setelah RFQ terbit wajib melalui Addendum Resmi bernomor dan menandai penawaran lama untuk dikonfirmasi ulang.",
    ruleDetail:
      "Berdasarkan BR-11 dan R-04, pembeli dilarang mengubah spesifikasi diam-diam. Begitu Addendum diterbitkan, semua penawaran UMKM yang sudah masuk otomatis berubah menjadi NEEDS_CONFIRMATION (Q-07) agar UMKM meninjau ulang harga & kesiapannya.",
    steps: [
      "Industri membuka detail RFQ (/industri/rfq/[id]) → klik 'Terbitkan Addendum'.",
      "Isi ringkasan perubahan, field yang diubah, nilai lama, dan nilai baru → simpan.",
      "UMKM membuka menu Penawaran Saya (/umkm/penawaran) atau cek ikon lonceng notifikasi.",
      "Tinjau perubahan di tab 'Addendum Resmi' pada detail RFQ.",
      "Klik 'Konfirmasi Tetap Berlaku' bila harga masih sesuai, atau klik 'Lihat / Revisi Penawaran' untuk memperbarui penawaran.",
    ],
    expectedResult:
      "Addendum tampil terstruktur (nama field, nilai sebelum → sesudah) di tab Addendum Resmi dan tidak dalam bentuk JSON mentah. Status penawaran UMKM berubah dari NEEDS_CONFIRMATION kembali aktif.",
    whatIfs: [
      {
        condition: "Addendum sudah dibuat Industri tetapi belum muncul di daftar konfirmasi UMKM",
        cause: "Penawaran UMKM sebelumnya masih berstatus DRAFT atau halaman belum di-refresh.",
        steps: [
          "Pastikan penawaran UMKM sudah berstatus SUBMITTED (bukan DRAFT).",
          "Refresh halaman /umkm/penawaran atau buka detail RFQ tab Addendum Resmi.",
          "Jika masih tidak muncul, laporkan lewat kotak Laporan Bug di bawah dengan nomor RFQ.",
        ],
      },
      {
        condition: "Industri tidak bisa memilih pemenang dari penawaran berstatus NEEDS_CONFIRMATION",
        cause: "UMKM belum menyetujui perubahan spesifikasi pada addendum terbaru.",
        steps: [
          "Minta UMKM (atau tunggu notifikasi) menekan tombol 'Konfirmasi Tetap Berlaku' atau mengirim revisi di /umkm/penawaran.",
          "Setelah status penawaran kembali valid, tombol penetapan pemenang aktif kembali.",
        ],
      },
    ],
    relatedCodes: ["7.4.3", "BR-11", "Q-01"],
    routeHref: "/umkm/penawaran",
    sortOrder: 50,
  },
  {
    ruleCode: "7.4.3",
    title: "Validasi Pengiriman Penawaran, Tenggat Waktu & Kapasitas (Q-01 s.d. Q-11)",
    category: "Penawaran & Sampel",
    roleScope: "UMKM",
    summary:
      "Penjelasan kode aturan 7.4.3 yang muncul saat penawaran ditolak karena validasi harga, tenggat waktu (BR-12), sumber bahan, kapasitas, atau persyaratan wajib.",
    ruleDetail:
      "Bagian 7.4.3 pada spesifikasi sistem mengatur seluruh syarat sah penawaran UMKM: (1) akun wajib VERIFIED (BR-01), (2) sebelum quotationDeadline (BR-12), (3) harga satuan > 0 dan semua item/lot terisi lengkap, (4) seluruh persyaratan wajib pada matriks kesesuaian harus dijawab SESUAI / ALTERNATIF / TIDAK_SESUAI, (5) kapasitas yang dialokasikan tidak melebihi sisa kapasitas aktif (peringatan Q-08), dan (6) bila total berbeda dari estimasi karena kuantitas/biaya tambahan/PPN maka sistem menghitung ulang secara otomatis.",
    steps: [
      "Buka /umkm/rfq/[nomor] → pastikan status VERIFIED dan tenggat belum lewat.",
      "Klik tombol biru 'Kirim Penawaran' (atau 'Lanjutkan Draft Penawaran').",
      "Isi harga satuan per item, pilih Sumber Bahan dari dropdown (dan isi kode/pemasok bila ada), lead time, serta kapasitas alokasi.",
      "Tambahkan biaya tambahan bila ada (mis. bordir tambahan / ongkos kirim), dan centang PPN bila berlaku.",
      "Jawab seluruh baris Matriks Kesesuaian Persyaratan (terutama yang berlabel Wajib).",
      "Klik 'Kirim Penawaran' → pop-up sukses akan muncul sebagai bukti terkirim.",
    ],
    expectedResult:
      "Total penawaran dihitung akurat (harga × kuantitas + biaya tambahan + PPN bila dicentang). Pop-up konfirmasi berhasil muncul dan penawaran tampil di /umkm/penawaran dengan status SUBMITTED.",
    whatIfs: [
      {
        condition: "Muncul error kode 7.4.3 saat klik 'Kirim Penawaran'",
        cause:
          "Salah satu syarat wajib belum terpenuhi: tenggat lewat, ada kolom wajib kosong, harga <= 0, persyaratan wajib belum dijawab, atau jumlah lot melebihi batas.",
        steps: [
          "Baca pesan detail pada pop-up merah yang muncul.",
          "Periksa ulang harga satuan tiap item (harus lebih dari Rp0) dan pastikan tidak ada huruf/simbol.",
          "Gulir ke bagian Matriks Kesesuaian Persyaratan — pastikan semua baris 'Wajib' sudah dipilih.",
          "Periksa tanggal tenggat RFQ; bila sudah lewat, penawaran tidak bisa dikirim lagi (BR-12).",
          "Jika semua sudah benar namun tetap gagal, kirim tiket di formulir Laporan Bug dengan menyertakan kode 7.4.3.",
        ],
      },
      {
        condition: "Nominal Total Penawaran tidak sesuai perkiraan manual",
        cause:
          "Ada biaya tambahan per item / sekali bayar atau opsi PPN yang ikut terhitung, atau kuantitas berbeda.",
        steps: [
          "Cek kolom kuantitas masing-masing item dan rincian Biaya Tambahan.",
          "Pastikan opsi centang PPN sesuai kebijakan harga penawaran Anda.",
          "Hitung ulang: (Harga Satuan × Kuantitas) + Biaya Tambahan (+ PPN bila aktif).",
        ],
      },
    ],
    relatedCodes: ["BR-01", "BR-12", "Q-01", "R-04"],
    routeHref: "/umkm/penawaran",
    sortOrder: 60,
  },
  {
    ruleCode: "BR-12",
    title: "Kunci Otomatis Penawaran Setelah Tenggat Waktu",
    category: "Penawaran & Sampel",
    roleScope: "BOTH",
    summary:
      "Penawaran baru atau revisi tidak dapat dikirim setelah tanggal & jam tenggat (quotationDeadline) RFQ berakhir.",
    ruleDetail:
      "Untuk menjaga keadilan tender (BR-12), server menolak setiap pengiriman penawaran yang melewati quotationDeadline meskipun tab browser dibuka sebelum tenggat berakhir.",
    steps: [
      "UMKM memantau kolom 'Batas Penawaran' pada halaman Cari RFQ (/umkm/rfq) dan Detail RFQ.",
      "Kirim penawaran final minimal 1 jam sebelum batas waktu berakhir.",
      "Bila pembeli ingin memperpanjang tenggat, pembeli menerbitkan Addendum Resmi (R-04).",
    ],
    expectedResult:
      "Setelah tenggat lewat, tombol pada halaman detail UMKM berubah menjadi 'Tenggat Lewat — Penawaran Terkunci'.",
    whatIfs: [
      {
        condition: "UMKM telat mengirim karena tenggat keburu lewat",
        cause: "Server mengunci pengajuan secara otomatis sesuai waktu server.",
        steps: [
          "Tidak ada bypass dari sisi UMKM.",
          "Jika pembeli masih membutuhkan tambahan penawaran, pembeli dapat menerbitkan Addendum perpanjangan quotationDeadline di /industri/rfq/[id].",
        ],
      },
    ],
    relatedCodes: ["7.4.3", "R-04"],
    routeHref: "/umkm/rfq",
    sortOrder: 70,
  },
  {
    ruleCode: "Q-01",
    title: "Tarik Penawaran & Revisi Klarifikasi (BR-03)",
    category: "Penawaran & Sampel",
    roleScope: "BOTH",
    summary:
      "UMKM dapat menarik penawaran sebelum ditetapkan pemenang; Industri dapat meminta maksimal 1 putaran revisi (BR-03).",
    ruleDetail:
      "Aturan BR-03 membatasi permintaan revisi oleh Industri maksimal 1 kali agar proses evaluasi tetap adil dan tidak menjadi lelang ulang tanpa akhir. Revisi oleh UMKM menaikkan versi (v1 → v2) dan mengubah status menjadi RESUBMITTED.",
    steps: [
      "Industri di /industri/penawaran klik 'Minta Revisi' → tulis catatan revisi → kirim.",
      "UMKM membuka /umkm/penawaran → lihat kotak Catatan Revisi dari pembeli → klik 'Revisi Penawaran'.",
      "Simpan & kirim ulang perubahan → versi naik otomatis menjadi v2 (RESUBMITTED).",
      "Bila UMKM batal menawar, klik 'Tarik Penawaran' → konfirmasi di modal pop-up khusus RantaiNaik.",
    ],
    expectedResult:
      "Catatan revisi tampil jelas di sisi UMKM dan versi penawaran bertambah. Penarikan penawaran mengubah status menjadi WITHDRAWN dan mencatat log.",
    whatIfs: [
      {
        condition: "Tombol 'Minta Revisi' sudah tidak tersedia di sisi Industri",
        cause: "Putaran revisi sudah digunakan 1 kali sesuai batas BR-03.",
        steps: [
          "Tinjau penawaran revisi (v2) yang sudah dikirim UMKM.",
          "Lanjutkan dengan 'Tambah ke Shortlist', 'Terima / Tetapkan Pemenang', atau 'Tolak Penawaran'.",
        ],
      },
    ],
    relatedCodes: ["7.4.3", "R-04", "7.4.6"],
    routeHref: "/industri/penawaran",
    sortOrder: 80,
  },
  {
    ruleCode: "T12",
    title: "Alur Sampel Pra-Produksi",
    category: "Penawaran & Sampel",
    roleScope: "BOTH",
    summary:
      "Untuk RFQ yang mewajibkan sampel, Industri dapat meminta, meninjau dengan skor 4 aspek (1–5), dan menyetujui sampel sebelum menetapkan pemenang.",
    ruleDetail:
      "Penilaian sampel menggunakan modal 4 aspek (kualitas bahan, kerapian jahitan/workmanship, ketepatan ukuran, dan finishing) skala 1–5. Hasil keputusan sampel menjadi syarat evaluasi pada RFQ dengan needSample = true.",
    steps: [
      "Industri membuka /industri/penawaran → klik 'Minta Sampel' pada kandidat yang dipilih.",
      "UMKM membuka menu Sampel (/umkm/sampel) → klik 'Catat Pengiriman Sampel' → isi nomor resi & URL dokumentasi foto.",
      "Industri membuka menu Sampel (/industri/sampel) → beri skor 1–5 pada 4 aspek → pilih keputusan APPROVED / REJECTED.",
    ],
    expectedResult:
      "Status sampel berubah sesuai keputusan dan muncul badge 'Sampel: APPROVED' pada kartu evaluasi penawaran serta notifikasi lengkap dengan pratinjau gambar.",
    whatIfs: [
      {
        condition: "Tidak bisa menetapkan pemenang karena sampel belum disetujui",
        cause: "RFQ mewajibkan sampel pra-produksi dan status sampel belum APPROVED.",
        steps: [
          "Buka /industri/sampel dan selesaikan peninjauan sampel terlebih dahulu.",
          "Jika sampel ditolak, pilih kandidat lain yang sampelnya sudah disetujui.",
        ],
      },
    ],
    relatedCodes: ["7.4.6", "BR-13"],
    routeHref: "/industri/sampel",
    sortOrder: 90,
  },
  {
    ruleCode: "7.4.6",
    title: "Penetapan Pemenang & Penerbitan PO / Order",
    category: "Order & Escrow",
    roleScope: "INDUSTRY",
    summary:
      "Setelah pemenang dipilih (mode Tunggal atau minimal 1 lot pada mode LOT), Industri wajib menerbitkan PO & Order untuk memulai escrow.",
    ruleDetail:
      "Setelah penawaran diterima (ACCEPTED), PO dibuat dengan snapshot harga & syarat kontrak yang tidak berubah. Bila PO sudah diterbitkan, tombol berubah menjadi 'Lihat Rincian PO →' agar tidak terjadi duplikasi PO.",
    steps: [
      "Industri membuka /industri/penawaran (atau dari detail RFQ klik 'Pilih Pemenang Tender').",
      "Pada mode Tunggal klik 'Terima & Tetapkan Pemenang'; pada mode LOT klik 'Tetapkan Pemenang Lot'.",
      "Klik tombol hijau 'Terbitkan PO & Order'.",
      "Setelah sukses, klik tombol 'Lihat Rincian PO →' untuk membuka halaman /industri/order/[id].",
    ],
    expectedResult:
      "PO baru muncul di /industri/order dan /umkm/order dengan status AWAITING_FUNDING.",
    whatIfs: [
      {
        condition: "Tombol 'Terbitkan PO & Order' masih muncul padahal PO sudah dibuat",
        cause: "Halaman belum tersinkronisasi atau terjadi cache browser.",
        steps: [
          "Lakukan hard refresh (Ctrl + Shift + R) pada /industri/penawaran.",
          "Periksa menu Order & Escrow (/industri/order) untuk memastikan PO sudah ada.",
          "Bila masih bisa terklik ulang, laporkan di kotak Laporan Bug di bawah.",
        ],
      },
    ],
    relatedCodes: ["BR-13", "BR-09"],
    routeHref: "/industri/order",
    sortOrder: 100,
  },
  {
    ruleCode: "BR-09",
    title: "Pendanaan Escrow 100%, Rekening Pencairan & Rilis Bertahap (30% / 70%)",
    category: "Order & Escrow",
    roleScope: "BOTH",
    summary:
      "Seluruh pembayaran wajib melalui simulasi escrow platform: didanai 100% di awal, rilis tahap 1 (30%) saat bahan tiba, dan tahap 2 (70%) saat lolos QC.",
    ruleDetail:
      "Ledger escrow bersifat append-only dan idempoten dengan invarian: Dana Masuk = Pencairan + Biaya Platform (komisi) + Refund + Saldo Tertahan. Pembayaran di luar platform tidak dilindungi escrow (BR-09). Rekening pencairan UMKM terkunci setelah disimpan dan hanya bisa diubah lewat tombol 'Edit Rekening'.",
    steps: [
      "Industri membuka detail PO (/industri/order/[id]) → klik 'Danai Escrow 100%' → konfirmasi di modal.",
      "UMKM membuka 'Order & Dana Escrow' (/umkm/order) → isi Bank, No. Rekening, Atas Nama → klik 'Simpan Rekening'.",
      "UMKM melaporkan milestone 'BAHAN_TIBA' dengan klik 'Laporkan Progres'.",
      "Industri klik 'Konfirmasi Bahan Tiba & Rilis 30%' → komisi platform dipotong otomatis dan sisa 70% tetap tertahan.",
      "Admin dapat memverifikasi keseimbangan seluruh mutasi di /admin/ledger.",
    ],
    expectedResult:
      "Status order berubah AWAITING_FUNDING → CONFIRMED → MATERIAL_READY, milestone 1. BAHAN_TIBA disorot hijau (RELEASED), dan /admin/ledger berstatus 'REKONSILIASI SEIMBANG'.",
    whatIfs: [
      {
        condition: "Input rekening pencairan tidak bisa diketik di /umkm/order",
        cause: "Data rekening sudah tersimpan dan sengaja dikunci untuk keamanan.",
        steps: [
          "Klik tombol 'Edit Rekening' di sebelah kanan form rekening.",
          "Ubah bank/nomor/atas nama, lalu klik 'Simpan Rekening' kembali.",
        ],
      },
      {
        condition: "Status di /admin/ledger tidak seimbang",
        cause: "Ada selisih antara total FUND_IN dengan (RELEASE + FEE + REFUND + saldo tertahan).",
        steps: [
          "Catat idempotency key dan nomor PO yang tampil pada tabel mutasi.",
          "Jangan mengubah/menghapus baris ledger secara manual (append-only); koreksi wajib melalui transaksi reversal resmi dan audit log.",
          "Segera buat tiket Laporan Bug dengan tingkat CRITICAL agar ditelusuri.",
        ],
      },
    ],
    relatedCodes: ["7.4.6", "T15", "BR-08"],
    routeHref: "/umkm/order",
    sortOrder: 110,
  },
  {
    ruleCode: "T15",
    title: "Pengiriman Barang, Pemeriksaan QC & Rework",
    category: "QC & Rework",
    roleScope: "BOTH",
    summary:
      "UMKM menandai pesanan dikirim (SHIPPED), Industri mengonfirmasi penerimaan barang, lalu mengisi QC per ukuran tanpa melebihi kuantitas dipesan.",
    ruleDetail:
      "Jumlah Diterima + Reject pada setiap ukuran tidak boleh melebihi jumlah Dipesan. Jika hasil QC 'Lolos' (PASSED), dana tahap 2 (70%) otomatis dirilis dikurangi komisi dan order menjadi COMPLETED. Jika gagal, Industri dapat meminta rework dengan tenggat baru atau membuka sengketa.",
    steps: [
      "UMKM di /umkm/order klik tombol biru 'Tandai Sudah Dikirim' → isi no. resi (opsional) → 'Ya, Tandai Dikirim'.",
      "Industri membuka detail PO (/industri/order/[id]) → klik 'Konfirmasi barang diterima'.",
      "Periksa tabel ukuran (kolom Dipesan sudah terisi default ke Diterima, Reject = 0). Ubah angka bila ada reject, dan klik '+ Tambah rincian cacat' bila perlu.",
      "Pilih hasil pemeriksaan (Lolos / Lolos dengan catatan / Gagal), tulis catatan, unggah foto bukti opsional → klik 'Simpan hasil QC'.",
    ],
    expectedResult:
      "Log QC tampil rapi dalam tabel ukuran + total. Bila PASSED, status menjadi COMPLETED / RELEASED, saldo escrow Rp0, dan notifikasi QC + order terkirim ke kedua pihak.",
    whatIfs: [
      {
        condition: "Kotak 'Penerimaan dan QC' belum menampilkan form input",
        cause: "UMKM belum menekan tombol 'Tandai Sudah Dikirim' atau Industri belum klik 'Konfirmasi barang diterima'.",
        steps: [
          "Pastikan UMKM sudah menandai order sebagai SHIPPED di /umkm/order.",
          "Setelah status SHIPPED, Industri klik 'Konfirmasi barang diterima' sehingga status menjadi RECEIVED dan form QC terbuka.",
        ],
      },
      {
        condition: "Baris ukuran pada form QC berwarna merah dan ditolak saat disimpan",
        cause: "Total Diterima + Reject melebihi angka pada kolom Dipesan.",
        steps: [
          "Kurangi nilai Diterima atau Reject agar jumlah keduanya tidak melebihi kuantitas Dipesan.",
          "Simpan ulang hasil QC.",
        ],
      },
    ],
    relatedCodes: ["BR-09", "7.12.5", "BR-04"],
    routeHref: "/industri/order",
    sortOrder: 120,
  },
  {
    ruleCode: "7.12.5",
    title: "Pembatalan Order & Mediasi Sengketa",
    category: "Pembatalan & Sengketa",
    roleScope: "BOTH",
    summary:
      "Pembatalan sebelum bahan tiba dikenai biaya admin 2%; setelah bahan tiba atau saat terjadi perselisihan, dana dibekukan dan diputus Admin.",
    ruleDetail:
      "Nominal tuntutan sengketa dibatasi maksimal sebesar sisa saldo escrow yang masih tertahan (7.12.5). Jika memilih 'Refund penuh', nominal otomatis terisi sebesar saldo tertahan. Pihak lawan memiliki waktu 3×24 jam untuk menanggapi bukti. Admin memutus dengan RELEASE_FULL, REFUND_FULL, SPLIT, atau REWORK_FIRST.",
    steps: [
      "Klik tombol 'Buka Sengketa' di kanan atas detail PO (atau buka menu Pusat Sengketa).",
      "Pilih Order, Alasan, Tuntutan, Nominal (maksimal saldo tertahan), dan tulis uraian kejadian → klik 'Ajukan sengketa'.",
      "Kedua pihak mengunggah bukti tambahan di /industri/sengketa atau /umkm/sengketa.",
      "Admin membuka Mediasi Sengketa (/admin/sengketa), meninjau bukti, dan menetapkan keputusan tertulis.",
    ],
    expectedResult:
      "Dana yang belum dirilis dibekukan (DISPUTED). Setelah Admin memutus, ledger mencatat rilis/refund, skor Readiness dan Reputasi Pembeli dihitung ulang otomatis.",
    whatIfs: [
      {
        condition: "Nominal tuntutan ditolak saat mengajukan sengketa",
        cause: "Nominal yang diisi melebihi sisa saldo escrow yang masih tertahan.",
        steps: [
          "Periksa angka saldo tertahan pada detail PO atau teks bantuan di bawah kolom nominal.",
          "Isi nominal tidak melebihi saldo tersebut (atau pilih 'Refund penuh' agar terisi otomatis).",
        ],
      },
      {
        condition: "Form pembatalan sebelum bahan tiba tidak tampil",
        cause: "Order sudah masuk tahap bahan tiba/produksi atau sudah berstatus COMPLETED.",
        steps: [
          "Untuk order yang sudah berjalan, gunakan pengajuan pembatalan berbasis bukti atau tombol 'Buka Sengketa'.",
          "Untuk order COMPLETED, transaksi telah ditutup penuh dan tidak dapat dibatalkan.",
        ],
      },
    ],
    relatedCodes: ["BR-09", "7.12.6", "BR-05"],
    routeHref: "/industri/sengketa",
    sortOrder: 130,
  },
  {
    ruleCode: "BR-04",
    title: "Ulasan Dua Arah Setelah Order Selesai",
    category: "Ulasan & Reputasi",
    roleScope: "BOTH",
    summary:
      "Industri dan UMKM saling memberi rating (1–5) dan komentar satu kali setelah order berstatus COMPLETED. Ulasan bersifat permanen.",
    ruleDetail:
      "Aturan BR-04 melarang pihak luar memberi ulasan, melarang ulasan sebelum order COMPLETED, dan mengunci ulasan setelah dikirim (tidak bisa diedit/dihapus) agar rekam jejak transaksi tetap objektif.",
    steps: [
      "Pastikan order sudah berstatus COMPLETED.",
      "Industri membuka /industri/order/[id], UMKM membuka /umkm/order.",
      "Gulir ke kotak 'Ulasan Dua Arah' → pilih bintang 1–5 → tulis komentar (opsional) → klik 'Kirim Ulasan'.",
      "Periksa ikon lonceng notifikasi — muncul log 'Ulasan Terkirim' sebagai bukti berhasil.",
    ],
    expectedResult:
      "Badge berubah menjadi 'Sudah Diulas', form terkunci permanen, notifikasi ULASAN muncul di kedua pihak, dan rating otomatis tampil di kotak 'REKAM JEJAK PEMBELI'.",
    whatIfs: [
      {
        condition: "Kotak 'Ulasan Dua Arah' tidak muncul di halaman order",
        cause: "Order belum berstatus COMPLETED (mis. masih SHIPPED atau IN_PRODUCTION).",
        steps: [
          "Selesaikan tahapan pengiriman dan QC hingga status order berubah menjadi COMPLETED.",
          "Refresh halaman order; panel ulasan akan langsung tampil.",
        ],
      },
    ],
    relatedCodes: ["7.12.6", "BR-05"],
    routeHref: "/umkm/order",
    sortOrder: 140,
  },
  {
    ruleCode: "7.12.6",
    title: "Rekam Jejak Pembeli & Pencegahan Bypass",
    category: "Ulasan & Reputasi",
    roleScope: "BOTH",
    summary:
      "UMKM dapat melihat reputasi pembeli industri (rating, ketepatan pendanaan, pembatalan sepihak, sengketa) langsung di halaman detail RFQ.",
    ruleDetail:
      "Kotak 'REKAM JEJAK PEMBELI' dihitung dari data nyata transaksi platform (7.12.6). Kontak langsung baru terbuka setelah penawaran SHORTLISTED (BR-08); transaksi di luar platform tidak dilindungi escrow dan melanggar ketentuan.",
    steps: [
      "UMKM membuka detail RFQ (/umkm/rfq/[nomor]).",
      "Lihat kotak 'REKAM JEJAK PEMBELI' pada kolom kanan.",
      "Perhatikan Rating Mitra UMKM, Ketepatan Pendanaan, Order Selesai, Pembatalan Sepihak, dan Jumlah Sengketa sebelum mengirim penawaran.",
    ],
    expectedResult:
      "Seluruh metrik menampilkan angka nyata dari database dan diperbarui setiap kali order selesai, dibatalkan, disengketakan, atau diulas.",
    whatIfs: [
      {
        condition: "Metrik masih tertulis 'Belum ada ulasan' atau '0 / 0'",
        cause: "Perusahaan industri tersebut belum memiliki order selesai yang diulas mitra UMKM.",
        steps: [
          "Tetap periksa status VERIFIED dan jaminan pendanaan 100% escrow sebelum menawar.",
        ],
      },
    ],
    relatedCodes: ["BR-04", "BR-08", "BR-09"],
    routeHref: "/umkm/rfq",
    sortOrder: 150,
  },
  {
    ruleCode: "BR-05",
    title: "Perhitungan Ulang Otomatis Readiness Score & Matching",
    category: "Readiness & Matching",
    roleScope: "UMKM",
    summary:
      "Readiness Score UMKM (0–100) dihitung ulang otomatis setiap ada peristiwa penting, termasuk QC selesai, lot gagal, sengketa diputus, atau ulasan masuk.",
    ruleDetail:
      "Skor terdiri dari 6 komponen: Legalitas, Kapasitas, Mutu, Rekam Jejak, Administrasi, dan Finansial (bobot dapat dikonfigurasi Admin). Skor ini ikut menentukan peringkat kecocokan RFQ (T9) di panel Kandidat UMKM pembeli.",
    steps: [
      "UMKM membuka menu Readiness Score (/umkm/readiness).",
      "Tinjau nilai tiap komponen dan daftar rekomendasi tercepat untuk naik tier.",
      "Lengkapi kekurangan (dokumen legalitas, kapasitas mesin, portofolio) di /umkm/profil.",
    ],
    expectedResult:
      "Snapshot skor baru tersimpan di database dan tercatat pada Audit Log Sistem Admin (/admin/audit) dengan entitas READINESS_SNAPSHOT.",
    whatIfs: [
      {
        condition: "Skor Kecocokan RFQ terlihat rendah (mis. 22%)",
        cause:
          "Data kapabilitas (kategori produk, bahan, dekorasi, kapasitas bulanan, atau dokumen legalitas) masih belum lengkap.",
        steps: [
          "Buka /umkm/profil dan lengkapi daftar kategori, bahan kain, dekorasi (bordir/sablon), dan kapasitas bulanan.",
          "Pastikan dokumen legalitas telah diverifikasi Admin.",
          "Kembali ke /umkm/rfq untuk melihat pembaruan persentase kecocokan.",
        ],
      },
    ],
    relatedCodes: ["BR-06", "T9"],
    routeHref: "/umkm/readiness",
    sortOrder: 160,
  },
  {
    ruleCode: "T9",
    title: "Matching Berperingkat & Direktori UMKM",
    category: "Readiness & Matching",
    roleScope: "INDUSTRY",
    summary:
      "Industri dapat melihat rekomendasi UMKM berperingkat (0–100) beserta alasan kecocokan langsung di dalam tab Kandidat UMKM pada detail RFQ.",
    ruleDetail:
      "Peringkat dihitung nyata dari kesesuaian kategori, kapasitas tersedia (kapasitas bulanan dikurangi komitmen aktif), bahan/dekorasi, lead time, lokasi, dan Readiness Score UMKM.",
    steps: [
      "Industri membuka detail RFQ (/industri/rfq/[id]).",
      "Klik tab 'Kandidat UMKM' → pelajari peringkat, skor, chip alasan, dan kapasitas.",
      "Klik 'Undang ke RFQ' untuk mengirim undangan langsung ke kotak masuk notifikasi UMKM.",
    ],
    expectedResult:
      "Tombol berubah menjadi 'Sudah Diundang' dan undangan langsung tampil di ikon lonceng UMKM serta di log undangan terkirim Industri.",
    whatIfs: [
      {
        condition: "Tab 'Kandidat UMKM' kosong (0 kandidat)",
        cause: "Belum ada akun UMKM lain yang berstatus VERIFIED di database.",
        steps: [
          "Pastikan ada akun UMKM yang sudah disetujui di /admin/verifikasi.",
        ],
      },
    ],
    relatedCodes: ["R-06", "BR-05"],
    routeHref: "/industri/mitra",
    sortOrder: 170,
  },
  {
    ruleCode: "BR-08",
    title: "Kerahasiaan Kontak & Anti-Bypass Platform",
    category: "Verifikasi & Akun",
    roleScope: "BOTH",
    summary:
      "Kontak langsung UMKM baru terlihat pembeli setelah penawaran masuk tahap SHORTLISTED demi menjaga persaingan sehat dan keamanan escrow.",
    ruleDetail:
      "Aturan BR-08 dan BR-10 melarang transaksi di luar platform. Admin berwenang menangguhkan (SUSPENDED) akun yang melanggar ketentuan.",
    steps: [
      "Selama tahap tanya jawab spesifikasi, gunakan tab 'Tanya Jawab Publik' pada halaman RFQ.",
      "Setelah mengevaluasi penawaran di /industri/penawaran, tambahkan kandidat ke SHORTLISTED sebelum berkoordinasi lebih lanjut.",
    ],
    expectedResult:
      "Seluruh diskusi spesifikasi tercatat rapi dan adil bagi semua penawar.",
    whatIfs: [
      {
        condition: "Akun ditangguhkan (SUSPENDED)",
        cause: "Admin menemukan pelanggaran ketentuan (BR-10).",
        steps: [
          "Seluruh RFQ/penawaran terbuka akan dibekukan dan order berjalan ditangani Admin.",
          "Ajukan klarifikasi melalui Admin platform.",
        ],
      },
    ],
    relatedCodes: ["BR-01", "BR-09"],
    routeHref: "/industri/penawaran",
    sortOrder: 180,
  },
];
