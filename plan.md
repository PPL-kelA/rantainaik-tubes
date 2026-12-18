# Plan Pengerjaan Jira PBI-137 s.d. PBI-139 (T8–T10)

**Branch:** `feat/pbi-137-139-lot-matching-quotation` (dibuat dari `main`)
**Cakupan:**
- **T8 — PBI-137** (Epic PBI-136): Pembagian RFQ menjadi 2–4 lot dengan standar acuan bersama (`FR-38`)
- **T9 — PBI-138** (Epic PBI-113): Rekomendasi UMKM (Matching) & alasan terbaca (`FR-15`, `FR-20`, `FR-21`, `FR-45`)
- **T10 — PBI-139** (Epic PBI-136): Penawaran per item & per lot dengan kapasitas terpakai (`FR-16`, `FR-33`, `FR-42`)

---

## Aturan Kerja & Verifikasi
- **Test-first:** Tulis unit test untuk aturan bisnis murni (`rules.ts`) terlebih dahulu sebelum implementasi.
- **Konvensi modul:** `src/modules/<modul>/` (`rules.ts`, `service.ts`, `repo.ts`, `schema.ts`, `*.test.ts`).
- **Uang & Tanggal:** Integer rupiah (tanpa float), tanggal UTC di DB dan tampil `Asia/Jakarta`.
- **Verifikasi tiap selesai PBI:**
  - `pnpm vitest run --fileParallelism=false`
  - `pnpm exec tsc --noEmit`
  - `pnpm exec eslint src/`
  - Perbarui `docs/HANDOFF.md` di akhir sesi.

---

## Fase 1 — T8: PBI-137 (Alokasi Lot & Standar Acuan Bersama)

**Dependensi:** T7 (RFQ berbasis item)
**Referensi utama:** `docs/spec/11-rfq.md` (7.3.3, R-08..R-12, contoh RFQ-0008), `docs/spec/22-data-model.md`, `docs/design/PROMPT_FIGMA.md` (P13 langkah 4, P7 variasi lot).

### 1.1 PBI-140 · Skema lot dan `splitIntoLots` (murni)
- [ ] Perbarui `prisma/schema.prisma` untuk `rfq_lot` dan `rfq_lot_size` (kolom: `mode_alokasi`, `maks_lot_per_umkm`, `aturan_konsistensi_bahan`, `standar_acuan`, `kebijakan_harga_lot`, `lot_backup`) + jalankan migrasi DB.
- [ ] Tulis unit test terlebih dahulu:
  - Contoh RFQ-0008: 200 kemeja → 4 lot (A & B: `5/18/18/7/2`, C & D: `5/17/17/8/3`, masing-masing total 50).
  - Kasus tepi: lot tidak habis dibagi, 2 lot, 4 lot, qty minimum lot dilanggar, jumlah lot di luar batas konfigurasi.
- [ ] Implementasikan fungsi murni `splitIntoLots(sizes, lotCount)` di `src/modules/rfq/rules.ts` (tanpa pecahan, total per ukuran & total per lot terjaga).

### 1.2 PBI-141 · Standar acuan dan validasi R-08..R-12 (murni)
- [ ] Tulis unit test untuk validasi R-08..R-12: qty minimum lot dilanggar, jumlah lot di luar batas konfigurasi, `maks_lot_per_umkm`.
- [ ] Implementasikan struktur standar acuan bersama (konsistensi bahan, tech pack terkunci/sampel acuan, toleransi dimensi, acuan warna, AQL) dan validasi R-08..R-12 sebagai fungsi murni bersifat saran/peringatan.

### 1.3 PBI-142 · UI wizard langkah 4 dan sisi UMKM
- [ ] Langkah 4 wizard RFQ (`/industri/rfq/baru`): pilihan `TUNGGAL` / `LOT`, tombol *Bagi rata* dan *Bagi sesuai proporsi*, tabel lot A–D yang dapat diedit dengan total otomatis, bilah validasi total.
- [ ] Detail RFQ sisi UMKM: tab **Lot** dan kartu **Standar acuan bersama**.
- [ ] Verifikasi manual: buat & simpan RFQ-0008, edit sel lot tidak cocok (muncul error), pilih lot 1 atau 5 (ditolak).

---

## Fase 2 — T9: PBI-138 (Rule-Based Matching & Direktori)

**Dependensi:** T5, T6, T7, T8
**Referensi utama:** `docs/spec/14-matching-readiness.md` (7.6), `docs/spec/23-architecture-stack.md` (`MatchingProvider`), `docs/spec/22-data-model.md` (`match_event`), `docs/design/PROMPT_FIGMA.md` (P6, P14, P15).

### 2.1 PBI-143 · `MatchingProvider`, filter, skor, dan `match_event`
- [ ] Pastikan tabel `match_event` di `prisma/schema.prisma` sesuai spec.
- [ ] Tulis unit test terlebih dahulu:
  - 1 tes lulus & gagal untuk masing-masing 8 filter wajib (Tahap A).
  - Tes skor 0–100 dari 7 komponen (Tahap B), tie-break (Readiness lalu waktu respons), UMKM tanpa riwayat memakai nilai netral 5, mode `LOT` per lot.
  - Fixture RFQ-0007: skor mendekati `86, 82, 74, 68` untuk 4 UMKM contoh.
- [ ] Implementasikan `MatchingProvider.rankCandidates(rfq)` dan `RuleBasedMatchingProvider` di `src/modules/matching/` (kapasitas tersedia = kapasitas bulanan - komitmen aktif; sementara 0 sampai T10), alasan kecocokan terbaca, dan pencatatan ke `match_event`.

### 2.2 PBI-144 · UI industri: kandidat, undangan, direktori (P14, P15)
- [ ] Halaman daftar kandidat (P14) di sisi industri dengan skor, alasan, dan urutan benar.
- [ ] Fitur undang UMKM ke RFQ + estimasi jumlah kandidat di wizard RFQ.
- [ ] Direktori UMKM (P15) dengan pencarian PostgreSQL full-text dan filter.

### 2.3 PBI-145 · UI UMKM: RFQ rekomendasi dan cari RFQ (P6)
- [ ] Halaman sisi UMKM (P6): RFQ rekomendasi, cari RFQ terbuka dengan filter, dan daftar periksa kelayakan.
- [ ] Pastikan RFQ `UNDANGAN` hanya terlihat oleh UMKM yang diundang (otorisasi server-side).
- [ ] Verifikasi manual: kapasitas terlalu kecil tidak muncul, ubah bobot matching mengubah urutan, `match_event` terisi.

---

## Fase 3 — T10: PBI-139 (Penawaran Item & Lot + Kapasitas Terpakai)

**Dependensi:** T7, T8, T9
**Referensi utama:** `docs/spec/12-quotation.md` (7.4, Q-01..Q-11), `docs/spec/22-data-model.md` (`quotation`, `quotation_item`, `quotation_extra_cost`, `quotation_compliance`, `quotation_lot`), `docs/spec/14-matching-readiness.md`, `docs/design/PROMPT_FIGMA.md` (P8, P9).

### 3.1 PBI-146 · Skema penawaran dan aturan Q (murni)
- [ ] Perbarui `prisma/schema.prisma` untuk `quotation`, `quotation_item`, `quotation_extra_cost`, `quotation_compliance`, `quotation_lot` (termasuk versi, riwayat versi, draft, tarik) + migrasi DB.
- [ ] Tulis unit test terlebih dahulu:
  - Contoh CV Karya Mandiri Konveksi: `118.000 x 200 + 96.000 x 100 + 350.000 + 200.000 = Rp33.750.000`, kesesuaian `7 dari 8`.
  - Aturan Q-01..Q-11: syarat wajib, versi baru, terkunci setelah tenggat (`BR-12`), lead time lewat target (peringatan, bukan penolakan), lot melebihi batas, kapasitas > 100%.
- [ ] Implementasikan aturan Q-01..Q-11 di `src/modules/quotations/rules.ts`.

### 3.2 PBI-147 · Kerahasiaan, kapasitas terpakai, hook addendum
- [ ] Tulis tes otorisasi terlebih dahulu: UMKM B tidak dapat membaca penawaran UMKM A melalui API/action mana pun (`Q-04`).
- [ ] Implementasikan perhitungan kapasitas terpakai (turunan `capacity_commitment`) + peringatan komitmen berlebih (`Q-08`), lalu hubungkan ke skor kapasitas di `RuleBasedMatchingProvider` (T9).
- [ ] Hubungkan hook Addendum RFQ sehingga penawaran terdampak berstatus *perlu konfirmasi* (`Q-07`).

### 3.3 PBI-148 · Form penawaran dan matriks kesesuaian (P8)
- [ ] Form P8: item, biaya tambahan dinamis, jadwal & kapasitas, komersial, sampel, matriks kesesuaian (persentase Sesuai, syarat wajib tidak boleh *Tidak sesuai*, alternatif wajib dijelaskan), lampiran, total otomatis.
- [ ] Verifikasi manual: kirim penawaran dengan rompi bahan alternatif → kesesuaian menjadi `7 dari 8`.

### 3.4 PBI-149 · Penawaran mode lot
- [ ] Tulis unit test: penawaran lot melebihi `maks_lot_per_umkm` ditolak; kapasitas & sumber bahan per lot tercatat.
- [ ] Implementasikan dukungan mode `LOT` pada quotation (pilih lot, harga satuan, lead time, kapasitas & sumber bahan per lot, kesediaan lot tambahan, harga disamakan).

### 3.5 PBI-150 · Daftar penawaran saya (P9)
- [ ] Halaman Daftar Penawaran Saya (P9) dengan status dan aksi (draft, kirim, revisi, tarik, konfirmasi addendum).
- [ ] Verifikasi manual: menawar 3 RFQ hingga kapasitas > 100% (peringatan muncul, tetap bisa kirim), kirim lewat tenggat (ditolak), akses URL penawaran UMKM lain (ditolak).
