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
      "Daftar akun baru di /register (pilih peran UMKM/Industri, isi kata sandi min. 8 karakter kombinasi huruf & angka, lalu centang persetujuan syarat & ketentuan / agreeTerms).",
      "UMKM membuka menu Profil & Portofolio (/umkm/profil), Industri membuka menu Profil & Legalitas (/industri/profil).",
      "Lengkapi identitas perusahaan, alamat operasional, dan kontak PIC (untuk UMKM gunakan tombol 'Edit Info Usaha' untuk mengisi tahun berdiri, jumlah penjahit, dan shift harian).",
      "Unggah berkas wajib (NIB, NPWP, serta dokumen pendukung) sesuai format yang diminta.",
      "Admin meninjau tiap dokumen satu per satu di /admin/verifikasi (status pratinjau kiri langsung tersinkronisasi per dokumen) lalu menyetujui akun menjadi VERIFIED.",
    ],
    expectedResult:
      "Badge akun di sidebar menampilkan ✓ Verified, banner kuning PENDING hilang, tombol 'Kirim Penawaran' (UMKM) dan 'Buat RFQ Baru' (Industri) menjadi aktif.",
    whatIfs: [
      {
        condition:
          "Tombol 'Kirim Penawaran' berwarna abu-abu / terkunci (BR-01)",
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
        condition:
          "Tombol 'Buat RFQ Baru' terkunci ('Posting Terkunci (BR-01)')",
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
        condition:
          "Skor Legalitas / Mutu tiba-tiba turun padahal dokumen pernah diunggah",
        cause:
          "Salah satu dokumen atau sertifikasi melewati batas tanggal validUntil.",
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
        cause:
          "RFQ bersifat UNDANGAN dan akun UMKM Anda belum terdaftar pada daftar undangan.",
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
      "Industri memilih Mode Alokasi 'LOT' saat membuat RFQ di /industri/rfq/baru, tentukan ukuran (mendukung preset 'All Size (Non-Pakaian)' atau ukuran kustom), lalu bagi seluruh item ke 2–4 lot (Bagi rata / Bagi sesuai proporsi).",
      "UMKM membuka form penawaran (/umkm/rfq/[nomor]/penawaran) dan mencentang lot yang masih OPEN (lot yang sudah WON otomatis dikunci 'Sudah Ditetapkan').",
      "Selama masih ada lot berstatus OPEN, RFQ berstatus AWARDED_PARTIAL tetap tampil di katalog /umkm/rfq dengan badge sisa lot terbuka.",
      "Di /industri/penawaran, Industri dapat menetapkan pemenang per lot (WON), menggunakan tombol 'Tawarkan ke Lot Terbuka' untuk merekomendasikan UMKM yang kalah ke lot lain (+ notifikasi UNDANGAN), atau memakai fitur 'Pecah Lot' untuk membagi lot OPEN menjadi 2 sub-lot independen (mis. B1 & B2).",
      "Setelah lot berstatus WON, klik tombol hijau 'Terbitkan PO & Order' pada kartu pemenang — setiap lot menghasilkan PO, escrow, dan QC independen.",
    ],
    expectedResult:
      "Sub-order terpisah terbentuk untuk tiap lot pemenang (berada dalam 1 grup Order Induk), dan tombol pada masing-masing kartu penawaran berubah menjadi 'Lihat Rincian PO →' ke orderId miliknya sendiri.",
    whatIfs: [
      {
        condition:
          "Lot A sudah punya pemenang, apakah Lot B masih bisa ditawar UMKM lain?",
        cause:
          "Ya — selama masih ada lot OPEN, RFQ berstatus AWARDED_PARTIAL dan tetap muncul di /umkm/rfq.",
        steps: [
          "Buka /umkm/rfq dan cari RFQ berbadge 'Awarded Partial · Sisa X/Y Lot'.",
          "Lot yang sudah WON otomatis terkunci; centang dan tawar lot yang masih OPEN.",
        ],
      },
      {
        condition:
          "Tidak ada 1 UMKM yang sanggup mengerjakan penuh satu lot yang tersisa",
        cause: "Kapasitas lot terlalu besar bagi satu mitra.",
        steps: [
          "Di /industri/penawaran, lihat strip 'Lot Masih Terbuka' di atas daftar evaluasi.",
          "Klik tombol 'Pecah Lot' → tentukan nama sub-lot (mis. B1 & B2) dan proporsi pembagian → klik 'Ya, Pecah Lot'.",
          "Setiap sub-lot baru berstatus OPEN dan nantinya memiliki PO serta escrow independen.",
        ],
      },
      {
        condition: "Tidak bisa memilih lebih dari 1 lot saat menawar",
        cause: "RFQ disetel oleh pembeli dengan batas maxLotsPerUmkm = 1.",
        steps: [
          "Periksa keterangan batas maksimal lot pada header detail RFQ.",
          "Batalkan centang lot sebelumnya sebelum memilih lot lain yang paling sesuai dengan kapasitas bengkel Anda.",
        ],
      },
      {
        condition:
          "Satu lot gagal QC, apakah lot pemenang lain ikut dibatalkan?",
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
        condition:
          "Addendum sudah dibuat Industri tetapi belum muncul di daftar konfirmasi UMKM",
        cause:
          "Penawaran UMKM sebelumnya masih berstatus DRAFT atau halaman belum di-refresh.",
        steps: [
          "Pastikan penawaran UMKM sudah berstatus SUBMITTED (bukan DRAFT).",
          "Refresh halaman /umkm/penawaran atau buka detail RFQ tab Addendum Resmi.",
          "Jika masih tidak muncul, laporkan lewat kotak Laporan Bug di bawah dengan nomor RFQ.",
        ],
      },
      {
        condition:
          "Industri tidak bisa memilih pemenang dari penawaran berstatus NEEDS_CONFIRMATION",
        cause:
          "UMKM belum menyetujui perubahan spesifikasi pada addendum terbaru.",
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
    title:
      "Validasi Pengiriman Penawaran, Tenggat Waktu & Kapasitas (Q-01 s.d. Q-11)",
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
        condition:
          "Tombol 'Minta Revisi' sudah tidak tersedia di sisi Industri",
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
        condition:
          "Tidak bisa menetapkan pemenang karena sampel belum disetujui",
        cause:
          "RFQ mewajibkan sampel pra-produksi dan status sampel belum APPROVED.",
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
    title: "Penetapan Pemenang, Penerbitan PO per Lot & Negosiasi RFQ Undangan",
    category: "Order & Escrow",
    roleScope: "INDUSTRY",
    summary:
      "Setelah pemenang dipilih (mode Tunggal atau tiap lot pada mode LOT), Industri menerbitkan PO & Order independen per pemenang.",
    ruleDetail:
      "Setelah penawaran diterima (ACCEPTED), PO dibuat dengan snapshot harga, termin rilis escrow kustom, dan syarat kontrak yang tidak berubah. Pada mode LOT (AWARDED_PARTIAL), setiap lot pemenang baru dibuatkan PO terpisah dalam satu OrderGroup. Bila ada negosiasi bahan/qty di luar spesifikasi awal, Industri dapat membuat RFQ Undangan kloning otomatis dari tombol 'Buat RFQ Undangan (Negosiasi) →'.",
    steps: [
      "Industri membuka /industri/penawaran (atau dari detail RFQ klik 'Pilih Pemenang Tender').",
      "Pada mode Tunggal klik 'Terima & Tetapkan Pemenang'; pada mode LOT klik 'Tetapkan Pemenang Lot'.",
      "Klik tombol hijau 'Terbitkan PO & Order' pada kartu penawaran pemenang.",
      "Setelah sukses, klik tombol 'Lihat Rincian PO →' untuk membuka PO milik lot/penawaran tersebut (/industri/order/[id]).",
      "Jika perlu negosiasi ulang spesifikasi/bahan dengan mitra tertentu, klik 'Buat RFQ Undangan (Negosiasi) →' agar seluruh field RFQ terisi otomatis sebagai draf undangan.",
    ],
    expectedResult:
      "PO baru muncul terpisah di /industri/order dan /umkm/order dengan status AWAITING_FUNDING (tidak menimpa PO lot sebelumnya).",
    whatIfs: [
      {
        condition:
          "Tombol 'Terbitkan PO & Order' masih muncul padahal PO sudah dibuat",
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
    title:
      "Pendanaan Escrow 100%, Termin Kustom, Kunci Tahap Produksi & Reset Progres",
    category: "Order & Escrow",
    roleScope: "BOTH",
    summary:
      "Seluruh pembayaran wajib melalui escrow platform: didanai 100% di awal, dirilis sesuai termin kustom RFQ (default 30%/70%) pada tahap bahan tiba dan lolos QC.",
    ruleDetail:
      "Ledger escrow bersifat append-only dan idempoten dengan invarian: Dana Masuk = Pencairan + Biaya Platform (komisi) + Refund + Saldo Tertahan (BR-09). Termin rilis tahap 1 & tahap 2 mengikuti konfigurasi tiap RFQ (mis. 20:80, 30:70, 40:60, atau 50:50). Tahap produksi 2–5 terkunci hingga Industri mengonfirmasi bahan tiba & merilis dana tahap 1. Setiap milestone yang belum berstatus RELEASED dapat direset lewat tombol 'Batalkan Progres' di dalam modal progres.",
    steps: [
      "Industri membuka detail PO (/industri/order/[id]) → klik 'Danai Escrow 100%' → konfirmasi di modal.",
      "UMKM membuka 'Order & Dana Escrow' (/umkm/order) → isi Bank, No. Rekening, Atas Nama → klik 'Simpan Rekening'.",
      "UMKM melaporkan milestone '1. BAHAN_TIBA' (default COMPLETE hijau) beserta catatan/bukti.",
      "Industri klik 'Konfirmasi Bahan Tiba & Rilis XX%' (sesuai termin RFQ) → komisi platform dipotong otomatis dan sisa termin tahap 2 tetap tertahan.",
      "Setelah dana tahap 1 dirilis, milestone 2–5 (START_CUTTING s.d. SIAP_KIRIM) terbuka untuk dilaporkan UMKM; bila salah input, gunakan tombol 'Batalkan Progres' di dalam modal milestone.",
      "Admin dapat memverifikasi keseimbangan seluruh mutasi di /admin/ledger.",
    ],
    expectedResult:
      "Status order berubah AWAITING_FUNDING → CONFIRMED → MATERIAL_READY, milestone 1. BAHAN_TIBA disorot hijau (RELEASED), setiap update memicu notifikasi kategori MILESTONE, dan /admin/ledger berstatus 'REKONSILIASI SEIMBANG'.",
    whatIfs: [
      {
        condition:
          "Milestone 2–5 tertulis 'Menunggu rilis dana tahap 1' di /umkm/order",
        cause:
          "Industri belum mengonfirmasi bahan tiba dan merilis dana tahap 1.",
        steps: [
          "Pastikan UMKM sudah melaporkan milestone 1. BAHAN_TIBA sebagai COMPLETE.",
          "Minta Industri membuka /industri/order/[id] lalu klik 'Konfirmasi Bahan Tiba & Rilis XX%'.",
          "Setelah dana tahap 1 dirilis, tombol 'Laporkan Progres' tahap 2–5 otomatis aktif.",
        ],
      },
      {
        condition: "Salah melaporkan progres atau catatan pada suatu milestone",
        cause: "Kesalahan input sebelum dana tahap terkait dirilis.",
        steps: [
          "Buka kembali modal 'Laporkan Progres' (atau 'Laporkan Progres Retur' untuk Industri).",
          "Klik tombol merah 'Batalkan Progres' di pojok kiri bawah modal.",
          "Milestone otomatis kembali ke status PENDING dengan catatan & bukti kosong.",
        ],
      },
      {
        condition: "Input rekening pencairan tidak bisa diketik di /umkm/order",
        cause:
          "Data rekening sudah tersimpan dan sengaja dikunci untuk keamanan.",
        steps: [
          "Klik tombol 'Edit Rekening' di sebelah kanan form rekening.",
          "Ubah bank/nomor/atas nama, lalu klik 'Simpan Rekening' kembali.",
        ],
      },
      {
        condition: "Status di /admin/ledger tidak seimbang",
        cause:
          "Ada selisih antara total FUND_IN dengan (RELEASE + FEE + REFUND + saldo tertahan).",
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
    title: "Pengiriman Barang, QC Auto-Kalkulasi & Alur Retur/Rework 3 Langkah",
    category: "QC & Rework",
    roleScope: "BOTH",
    summary:
      "UMKM menandai pesanan siap/dikirim, Industri mengisi QC (otomatis menghitung Diterima/Reject dari rincian cacat), dan bila ada reject berjalan alur retur/rework 3 langkah sambil menahan escrow tahap 2.",
    ruleDetail:
      "Jumlah Diterima + Reject tiap ukuran tidak boleh melebihi jumlah Dipesan. Penambahan 'Rincian cacat' otomatis mengurangi Diterima, mengakumulasi Reject, dan memindahkan hasil ke 'Lolos dengan catatan'. Sesuai Opsi A, bila hasil FAILED atau PASSED_WITH_NOTES dengan unit reject > 0, dana tahap 2 tetap ditahan dan muncul 3 milestone dinamis: 6. RETUR_DARI_INDUSTRI (diperbarui Industri), 7. PROSES_REWORK_UMKM (UMKM), dan 8. KIRIM_PERBAIKAN (UMKM).",
    steps: [
      "UMKM melaporkan milestone 5. SIAP_KIRIM ('READY' kuning), lalu klik tombol biru 'Tandai Sudah Dikirim' → isi no. resi (opsional) → badge berubah menjadi 'COMPLETE' hijau beserta no. resi.",
      "Industri membuka detail PO (/industri/order/[id]) → klik 'Konfirmasi barang diterima'.",
      "Periksa tabel ukuran; bila ada cacat klik '+ Tambah rincian cacat' (kolom Diterima & Reject terhitung otomatis) → pilih hasil pemeriksaan → klik 'Simpan hasil QC'.",
      "Jika ada unit reject/gagal: (a) Industri melaporkan '6. RETUR_DARI_INDUSTRI' lewat tombol 'Laporkan Progres Retur'; (b) UMKM melaporkan '7. PROSES_REWORK_UMKM' (IN_PRODUCTION → COMPLETE); (c) UMKM melaporkan '8. KIRIM_PERBAIKAN' (READY kuning) lalu klik 'Tandai Perbaikan / Rework Sudah Dikirim'.",
      "Industri melakukan QC ulang hingga lolos (PASSED) untuk merilis sisa dana tahap 2 dan menyelesaikan order.",
    ],
    expectedResult:
      "Log QC tampil rapi dalam tabel ukuran + total, setiap progres mengirim notifikasi MILESTONE ke kedua pihak. Saat QC ulang PASSED, status menjadi COMPLETED / RELEASED dan saldo escrow Rp0.",
    whatIfs: [
      {
        condition: "Kotak 'Penerimaan dan QC' belum menampilkan form input",
        cause:
          "UMKM belum menekan tombol 'Tandai Sudah Dikirim' atau Industri belum klik 'Konfirmasi barang diterima'.",
        steps: [
          "Pastikan UMKM sudah menandai order sebagai SHIPPED di /umkm/order.",
          "Setelah status SHIPPED, Industri klik 'Konfirmasi barang diterima' sehingga status menjadi RECEIVED dan form QC terbuka.",
        ],
      },
      {
        condition:
          "Baris ukuran pada form QC berwarna merah dan ditolak saat disimpan",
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
        cause:
          "Nominal yang diisi melebihi sisa saldo escrow yang masih tertahan.",
        steps: [
          "Periksa angka saldo tertahan pada detail PO atau teks bantuan di bawah kolom nominal.",
          "Isi nominal tidak melebihi saldo tersebut (atau pilih 'Refund penuh' agar terisi otomatis).",
        ],
      },
      {
        condition:
          "Order COMPLETED / saldo escrow Rp0 tidak muncul di dropdown sengketa",
        cause:
          "Sesuai kebijakan keamanan escrow, sengketa hanya dapat dibuka pada order yang masih memiliki saldo escrow tertahan (> Rp0) dan belum RELEASED.",
        steps: [
          "Periksa status escrow pada rincian PO — bila sudah RELEASED dan saldo Rp0, transaksi telah selesai penuh.",
          "Bila terjadi kendala pasca-order selesai, gunakan kotak Laporan Bug atau ulasan dua arah (BR-04) untuk dokumentasi.",
        ],
      },
      {
        condition: "Form pembatalan sebelum bahan tiba tidak tampil",
        cause:
          "Order sudah masuk tahap bahan tiba/produksi atau sudah berstatus COMPLETED.",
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
        cause:
          "Order belum berstatus COMPLETED (mis. masih SHIPPED atau IN_PRODUCTION).",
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
        cause:
          "Perusahaan industri tersebut belum memiliki order selesai yang diulas mitra UMKM.",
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
