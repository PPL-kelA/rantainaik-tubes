# RantaiNaik

Platform pengadaan tekstil B2B (model broker) yang menghubungkan industri/pembeli dengan UMKM konveksi: RFQ berbasis item (tunggal atau lot), matching kandidat berperingkat, penawaran terstruktur, sampel pra-produksi, scoring kesiapan (*Readiness Score*), perlindungan pembayaran escrow berbasis milestone, QC/rework, mediasi sengketa, ulasan dua arah, notifikasi in-app, serta pusat bantuan FAQ & pelaporan bug.

Dikembangkan oleh:
- **Kalingga Rafif Danisworo Kusnaji** — Project Manager / Full-Stack Dev
- **Rahmawati Suci Maulana** — Full-Stack Dev
- **Andhika Presario Achmad** — Full-Stack Dev
- **Muhammad Raihan Divanda** — Full-Stack Dev
- **Dhimas Aqillah Syah** — Full-Stack Dev
- **Rafy Aderahma Putra** — Full-Stack Dev
- **Murdiansyah Pratama** — Full-Stack Dev

---

## Prasyarat Lingkungan

- **Node.js**: `v20.x` ke atas (direkomendasikan `v24.x`)
- **pnpm**: `v9.x` atau `v12.x`
- **PostgreSQL**: `v15` / `v16` (cloud seperti Neon/Supabase atau Docker — **tidak** mendukung MySQL/XAMPP)
- **Git**: `v2.x`

> **Catatan pnpm di macOS**: Jika `pnpm` belum ada di PATH terminal, jalankan:
> ```bash
> export PATH="$HOME/Library/pnpm:$PATH"
> ```

---

## Variabel Lingkungan (`.env`)

Salin `.env.example` menjadi `.env` (**jangan commit `.env`**):

```bash
cp .env.example .env
```

Variabel utama yang wajib diisi:

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | Connection string PostgreSQL utama (boleh pooled URL pada Neon/Supabase) |
| `DIRECT_URL` | Connection string PostgreSQL tanpa pooler (digunakan oleh Prisma migrate) |
| `AUTH_SECRET` | Secret Auth.js (`openssl rand -base64 32`) |
| `AUTH_URL` | URL aplikasi (`http://localhost:3000` untuk lokal, atau URL deployment produksi) |
| `ESCROW_PROVIDER` | Gunakan `simulated` pada Fase 1 (tanpa uang sungguhan) |
| `STORAGE_PROVIDER` | Penyedia unggah file (`cloudinary` / `supabase` / `s3`) + kredensial terkait |
| `RESEND_API_KEY` / `EMAIL_FROM` | Opsional untuk pengiriman email eksternal |

---

## Cara Menjalankan & Update Setelah Pull (Aman untuk DB Utama)

### A. Untuk Tim yang Menggunakan Database Utama / Bersama (Recommended)
Branch **T9–T17 + Pusat Bantuan** menambahkan **3 tabel baru yang bersifat additive / non-destruktif** (`reviews`, `help_entries`, `bug_reports`) dan 3 enum (`HelpRoleScope`, `BugSeverity`, `BugStatus`). **Tidak ada tabel atau kolom lama yang diubah atau dihapus.**

Setelah `git pull` / checkout branch ini:

```bash
pnpm install
pnpm prisma migrate deploy
pnpm prisma generate
pnpm run dev
```

> **PENTING:** **Jangan** menjalankan `prisma migrate reset` atau `prisma db push --force-reset` pada database utama tim agar data transaksi tidak hilang.
>
> *Alternatif* jika database utama sebelumnya dikelola dengan `db push` (bukan riwayat `prisma migrate`): jalankan `pnpm prisma db push` (tanpa `--force-reset`) lalu `pnpm prisma generate`.

### B. Untuk Setup dari Database Kosong (Lokal / Dev Pribadi)
```bash
pnpm install
pnpm prisma migrate deploy
pnpm prisma generate
pnpm run db:seed
pnpm run dev
```

### C. Auto-Seed Data FAQ & Aturan (`help_entries`)
Tabel `help_entries` berisi **18 panduan aturan & What-If** bawaan (`BR-01` s.d. `BR-13`, `R-04`, `R-06`, `Q-01`, `7.4.3`, `7.4.6`, `7.12.5`, `7.12.6`, `T9`, `T12`, `T15`) yang akan **otomatis terisi saat halaman `/umkm/bantuan`, `/industri/bantuan`, atau `/admin/bantuan` pertama kali dibuka** jika tabel masih kosong — tidak wajib menjalankan seed manual tambahan.

> **Catatan Windows:** Jika `pnpm prisma generate` gagal dengan error `EPERM` (`query_engine-windows.dll.node`), hentikan dulu server `pnpm dev` (`Ctrl+C`), jalankan `pnpm prisma generate`, lalu nyalakan kembali `pnpm dev`.

---

## Ringkasan Pembaruan Utama (T9 – T17 & Pusat Bantuan)

- **T9 (Matching & Kandidat Berperingkat):** Panel tab `Kandidat UMKM` di detail RFQ Industri (`/industri/rfq/[id]`) dengan skor nyata `0–100`, chip alasan, kapasitas tersedia, dan tombol `Undang ke RFQ`; badge `Kecocokan XX%` nyata di `/umkm/rfq`.
- **T10 (Penawaran UMKM):** Form penawaran terstruktur mode `TUNGGAL` & `LOT` (`/umkm/rfq/[id]/penawaran`), dropdown sumber bahan, validasi tenggat (`BR-12`), konfirmasi addendum (`R-04` / `Q-07`), serta modal konfirmasi/error kustom.
- **T11–T12 (Evaluasi, Award & Sampel):** Shortlist, 1 putaran revisi (`BR-03`), penetapan pemenang tunggal/lot, penerbitan PO & tombol `Lihat Rincian PO →`, serta modal penilaian sampel 4 aspek (1–5).
- **T13–T14 (Order, Escrow 100% & Rilis 30%):** Pendanaan escrow 100%, kunci/edit rekening pencairan UMKM (`/umkm/order`), konfirmasi bahan tiba & rilis tahap 1 (30%) dengan komisi platform dan ledger append-only (`/admin/ledger`).
- **T15–T16 (Pengiriman, QC, Rework & Sengketa):** Tombol `Tandai Sudah Dikirim` (UMKM), form QC per ukuran dengan kolom `Dipesan` & validasi `Diterima + Reject <= Dipesan`, log QC berbentuk tabel rapi, pembatalan modal kustom, dan batas nominal tuntutan sengketa sesuai sisa saldo escrow.
- **T17 (Ulasan, Reputasi, Dashboard, Notifikasi & Audit):**
  - **Ulasan Dua Arah (`BR-04`):** Form ulasan pasca-`COMPLETED` yang terkunci permanen di `/industri/order/[id]` dan `/umkm/order` (tabel `reviews`).
  - **Rekam Jejak Pembeli (`7.12.6`):** Ditampilkan nyata pada kartu kanan `/umkm/rfq/[id]` (rating, ketepatan pendanaan, order selesai, pembatalan sepihak, sengketa).
  - **Dashboard Data Nyata (`FR-09`, `FR-27`):** `/umkm` (daftar RFQ DB + skor kecocokan), `/industri` (hitungan 30%/70% dari nilai kontrak awal), dan `/admin` (strip **Laporan Ringkasan Admin (FR-09)**).
  - **Kotak Masuk Notifikasi ala Email:** Ikon lonceng di header sidebar mencakup log undangan RFQ, penawaran/addendum/revisi, sampel, order/escrow, rekening, dokumen, hasil QC, sengketa, ulasan terkirim/diterima, dan tiket bug.
  - **Audit Log Viewer Admin:** `/admin/audit` dengan filter entitas, pencarian, dan detail JSON expandable.
- **Pusat Bantuan, FAQ Aturan, What-If & Tiket Laporan Bug:**
  - `/umkm/bantuan` dan `/industri/bantuan`: Panduan sesuai tombol sebenarnya, *expected result*, skenario *What-If*, penelusuran aturan terkait (modal klik-berantai), dan formulir **Lapor Bug / Tiket Kendala**.
  - `/admin/bantuan`: Tambah/edit/hapus seluruh entri FAQ/aturan serta kelola status & tanggapan tiket laporan bug.

---

## Akun Demo Hasil Seed (`pnpm run db:seed`)

Kata sandi default seluruh akun demo: **`Password123`**

| Peran | Email | Status |
|---|---|---|
| Admin Platform | `admin@rantainaik.id` | `VERIFIED` |
| Industri | `industri@nusantara.id` | `VERIFIED` |
| UMKM | `umkm@karyamandiri.id` | `VERIFIED` |
| UMKM (Pending) | `umkm.pending@sinar.id` | `PENDING` |

---

## Daftar Skrip Tersedia

| Skrip | Deskripsi |
|---|---|
| `pnpm run dev` | Menjalankan server dev Next.js (Turbopack) di port 3000 |
| `pnpm run build` | Generate Prisma Client + build produksi Next.js |
| `pnpm run start` | Menjalankan build produksi secara lokal |
| `pnpm run lint` | Menjalankan ESLint dan pemeriksaan formatting Prettier |
| `pnpm run lint:fix` | Memperbaiki otomatis error formatting ESLint dan Prettier |
| `pnpm run typecheck` | Menjalankan typecheck TypeScript (`tsc --noEmit`) |
| `pnpm run test` | Menjalankan unit test dengan Vitest |
| `pnpm run test:watch` | Menjalankan Vitest dalam mode watch interaktif |
| `pnpm run test:e2e` | Menjalankan end-to-end (e2e) test dengan Playwright |
| `pnpm run db:generate` | Men-generate Prisma Client |
| `pnpm run db:migrate` | Menjalankan migrasi database Prisma (development) |
| `pnpm run db:seed` | Menjalankan data seeding database |
| `pnpm run db:studio` | Membuka UI Prisma Studio untuk mengelola data |

> **Tips Windows:** Bila Vitest paralel kehabisan memori, jalankan dengan `pnpm vitest run --fileParallelism=false`.

---

## Struktur Rute Utama

- **`/`**: Halaman publik / beranda platform
- **`/umkm`**: Beranda Mitra (`/`), `/umkm/rfq`, `/umkm/penawaran`, `/umkm/sampel`, `/umkm/readiness`, `/umkm/profil`, `/umkm/order` (Order & Dana Escrow), `/umkm/sengketa`, `/umkm/bantuan` (FAQ, Aturan & Lapor Bug)
- **`/industri`**: Dashboard Pengadaan (`/`), `/industri/rfq`, `/industri/rfq/baru`, `/industri/penawaran`, `/industri/mitra`, `/industri/sampel`, `/industri/order`, `/industri/sengketa`, `/industri/profil`, `/industri/bantuan` (FAQ, Aturan & Lapor Bug)
- **`/admin`**: Dashboard Admin & Laporan Ringkasan (`FR-09`), `/admin/verifikasi`, `/admin/sengketa`, `/admin/ledger`, `/admin/audit`, `/admin/konfigurasi`, `/admin/bantuan` (Kelola FAQ & Tiket Bug)

---

## Token Desain & UI

Aplikasi menggunakan tema **Industrial / Upwork-like**:
- **Latar Halaman**: `#FAFBFC` / `#FFFFFF`
- **Border Hairline**: `#E5E7EB` (radius `4px`, badge/chip `2px` tanpa pill)
- **Aksen Utama**: `#2862E0` (hover `#2858B8`, tint `#EFF4FE`)
- **Tipografi**: Heading / Sans bersih + monospace untuk nomor RFQ/PO, kode aturan, dan angka tabular.
