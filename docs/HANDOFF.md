# HANDOFF: status kerja terkini

> File ini adalah **memori bersama** antar sesi dan antar akun. Agen membacanya di awal sesi dan memperbaruinya di akhir sesi (`/handoff`). Tulis ringkas dan konkret.

## Update terbaru — Fase 0 rencana perbaikan kode (2026-12-27, branch `feat/pbi-138-interaksi-rfq`)
- **Disambungkan ke server (persist):**
  - Jawaban Q&A industri: `IndustriRfqDetailClient` memanggil `answerQuestionAction` + `router.refresh()`; `answerQuestionAction` kini merevalidasi path berdasarkan `rfqId` (sebelumnya memakai `questionId`).
  - Addendum industri: modal memanggil `createAddendumAction` + `router.refresh()`, error/loading ditampilkan.
  - Undangan UMKM: schema `inviteUmkmSchema`, repo `findUmkmOrgById`/`createInvitation` (upsert), service `inviteUmkm` (hanya pemilik RFQ, RFQ OPEN, UMKM VERIFIED), action `inviteUmkmAction`, modal `UmkmScoutingClient` memanggil action. 4 unit test (`service.invite.test.ts`).
- **Data mock dibuang / diganti query nyata:** kartu Order/Escrow dashboard industri dari `listIndustryOrders`; kartu & Readiness dashboard UMKM dari `listUmkmOrders`, `listUmkmQuotations`, `getOrganizationCapabilitiesSummary`, `getReadinessDashboardData`; tab Penawaran Masuk detail RFQ dari `listIndustryEvaluationQuotations` (empty state); `/umkm/penawaran` dari `listUmkmQuotations` (empty state); fallback angka fiktif direktori UMKM dihapus; badge "Kecocokan 80%" di `/umkm/rfq` dihapus; kartu "12 UMKM" wizard langkah 10 diganti keterangan belum tersedia; link "Pusat Bantuan & Panduan" diarahkan ke `/#bantuan` (bukan `/panduan` 404).
- **Catatan:** repo `quotations` belum punya action/service simpan-kirim penawaran (Fase 1). `getOrganizationCapabilitiesSummary` ada di `src/modules/organizations/repo.ts`. `listUmkmQuotations` ada di `src/modules/quotations/repo.ts`.
- **Belum dikerjakan dari Fase 0:** item 0.3 (panel kandidat berperingkat + estimasi kandidat nyata + skor kecocokan UMKM nyata) karena perlu keputusan pemetaan data RFQ (`categoryType`/fabric teks) ke vocabulary `MatchingRfqInput`/`CandidateCapabilityInput` sebelum memanggil `rankAndLogCandidates`; item 0.5 (anomali data RFQ-0024 lot & dokumen CV Karya Mandiri) butuh izin menulis DB demo. Semua test 168 lulus, typecheck & eslint file berubah hijau.
- **Verifikasi GUI:** jalankan `05-Panduan-Pemakaian-Website.md` Bagian 0.1–0.4 & 0.6 setelah deploy.

## Update terbaru — pemulihan produksi + uji live (2026-12-25)
- **DB produksi tertinggal dari skema `main`.** `main@7dd263a` (merge PR #15 PBI-162/163 + PR #16 PBI-171/176) memakai tabel/kolom yang belum ada di DB yang dipakai deployment: `orders`, `order_groups`, `order_milestones`, `escrow_accounts`, `escrow_ledger_entries`, `fundings`, `payout_accounts`, `qc_records`, `qc_defects`, `disputes`, `dispute_evidence`, kolom `orders.on_time_delivery/reject_rate/received_at/rework_due_at/inactivity_*`, dan `platform_configs.umkm_inactivity_days`.
- **Gejala:** 500 (`This page couldn’t load`) di `/industri/order`, `/umkm/order`, `/industri/sengketa`, `/umkm/sengketa`, `/admin/sengketa`, `/admin/ledger`, `/umkm/readiness`, dan award (`/industri/order?awardRfq=…`). Halaman yang tidak menyentuh `Order` normal.
- **Perbaikan:** `prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel prisma/schema.prisma --script` ditinjau (11 CREATE TABLE, 16 ALTER TABLE, tanpa DROP/ALTER COLUMN), lalu dieksekusi add-only dengan `prisma db execute` ke Neon produksi. Diff pasca-eksekusi kosong; seluruh halaman di atas kini tampil normal dengan empty state. Sesuai D-017 (add-only, data aman).
- **Penerbitan RFQ gagal 3/3** (TUNGGAL & LOT) dengan `Transaction already closed … timeout 5000 ms` yang bocor ke UI. Diperbaiki di branch `fix/rfq-publish-timeout`: timeout transaksi 20 dtk/maxWait 10 dtk (`src/modules/rfq/repo.ts`) + helper `toUserMessage` (`src/lib/errors.ts`, 5 unit test) yang menyembunyikan error Prisma/internal. Commit `589134e`. Verifikasi lokal (dev server ke DB live): RFQ-0025 terbit, mode LOT, 4 lot × 50 pcs = 200 pcs, tab Lot UMKM menampilkan rincian ukuran per lot.
- **Masih terbuka (bukan scope sesi ini):** UI bidding UMKM masih placeholder "aktif di Tahap 10" (tidak ada `createQuotation`), tab "Penawaran Masuk" di `IndustriRfqDetailClient.tsx` masih mock `QUO-001/002`, `/umkm/penawaran` masih `baselineQuotations` mock, dan permintaan sampel baru bisa dibuat dari evaluasi penawaran — sehingga alur shortlist→award→sampel→order→escrow belum bisa diuji end-to-end. Data uji `RFQ-0025` (TEST) ada di DB live; hapus bila demo butuh data bersih.
- **Belum di-deploy:** perbaikan timeout baru ada di branch; situs produksi masih build 2026-12-23.

## Update terbaru — Sprint 6 T15/T16 (2026-12-19)
- **T15 QC/escrow/LOT:** QC per ukuran kini mensyaratkan pasangan ukuran accepted/rejected yang konsisten; bukti QC dibatasi ke JPG/PNG/WebP; metrik reject rate tersimpan; pembaruan Readiness dipicu setelah QC dan mengambil metrik order selesai/FAILED. Rilis dana tetap memakai ledger transaksional; QC, rework, auto-confirm, penerimaan parsial LOT dan refund sudah diimplementasikan.
- **T16 pembatalan/inaktivitas/sengketa:** aksi admin menetapkan order UMKM tidak aktif ke FAILED dan merefund saldo tersisa; skor Readiness disegarkan sesudahnya. Snapshot metrik buyer (pembatalan yang tercatat, pendanaan kedaluwarsa, jumlah sengketa) diperbarui setelah pembatalan/putusan dan dicatat melalui audit. Keputusan sengketa juga memicu pembaruan Readiness UMKM.
- **Admin ledger:** `/admin/ledger` kini membaca mutasi aktual dan saldo escrow dari database, memakai agregat seluruh ledger untuk rekonsiliasi (bukan angka contoh), serta membatasi tabel ke 500 mutasi terbaru.
- **Validasi kode:** `pnpm run typecheck` lulus; full Vitest `--fileParallelism=false` lulus (159 tes / 30 file); ESLint file terkait exit 0 (ada satu warning lama `updatedOrder` tidak dipakai di `cancellation-repo.ts`); Prettier file terkait lulus.
- **Prisma/database:** `prisma validate` lulus; migrasi `20261219160000_t15_qc_t16_disputes` add-only belum dijalankan. Atas konfirmasi bahwa migrasi `20261219105437_pbi162_163_orders_escrow` belum pernah diterapkan, SQL diperbaiki menjadi `TEXT NOT NULL` dan indeks yang hilang ditambahkan; nama indeks diverifikasi terhadap SQL hasil `prisma migrate diff` dari schema. Tidak ada koneksi DB produksi yang dipakai.
- **Sisa:** migrasi T15/T16 masih perlu diterapkan pada lingkungan DB yang sesuai. Jangan jalankan `migrate`/`db push` ke Neon tanpa konfigurasi dan persetujuan operasional.

**Terakhir diperbarui:** 2026-12-19, oleh: Copilot (implementasi PBI-162/PBI-163 dan bagian PBI-164 s.d. PBI-170)
**Branch aktif:** feat/pbi-162-163-orders-escrow
**Fase / sprint:** T8–T10 (PBI-137 s.d. PBI-139) — Skema, Rules, Unit Test, & UI Wizard Lot

## Status ringkas
- **PBI-162/PBI-163 (2026-12-19)**: ditambahkan skema Prisma `OrderGroup`, `Order`, `OrderMilestone`, `EscrowAccount`, `EscrowLedgerEntry`, `Funding`, dan `PayoutAccount` beserta migrasi SQL. Ditambahkan rules order/milestone, service pembuatan order idempoten dari pemenang, aturan escrow/komisi, pendanaan escrow, rilis bertahap berbasis milestone, serta guard role pada service rilis. Halaman industri kini mengambil order real; halaman UMKM `/umkm/order` menampilkan sub-order milik organisasi. Tes aturan PBI-164/166/168–170 lulus, typecheck dan lint file terkait lulus.
- **Incident deployment 2026-12-18 (DIPULIHKAN)**: semua halaman `/industri/*` yang memanggil `listRfqs()` 500 di Vercel (`rantainaik-tubes-v2.vercel.app`) karena commit `3a84b33` mengubah `schema.prisma` tanpa migrasi — DB produksi belum punya kolom/tabel baru (`P2022: column rfqs.allow_backup_lot does not exist`). Diperbaiki dengan `npx prisma db push` (add-only) langsung ke Neon. Verifikasi pasca-fix: `/industri`, `/industri/rfq`, `/industri/mitra`, `/industri/order`, `/industri/penawaran`, `/industri/profil`, `/industri/rfq/baru` semua 200 dengan akun demo Industri. Catatan & keputusan: `docs/DECISIONS.md` D-017. Perubahan skema berikutnya wajib disertai migrasi (pertimbangkan `prisma migrate dev`), dan `db push` pada perubahan destruktif dilarang tanpa konfirmasi.

- **Perbaikan CI PBI-140/PBI-146**: pembagian sisa qty lot diseimbangkan secara global agar contoh RFQ-0008 cocok dengan spec; tes Q-05 kini memeriksa pesan tenggat sesuai kapitalisasi. Verifikasi: 115/115 unit test lulus, typecheck dan lint pada file terkait lulus.
- **Audit keamanan scoped (kebocoran data) dijalankan** — laporan: `~/security-audit-skill/rantainaik-tubes/run-1/REPORT.md`. Diperbaiki: F1 guard ADMIN di `verifyUserAction`/`suspendUserAction` (src/modules/auth/actions.ts); F2 ownership check detail RFQ industri via `canViewIndustryRfq` (src/modules/rfq/ownership.ts, dipakai di src/app/(industri)/industri/rfq/[id]/page.tsx); F3 `answerQuestion` kini verifikasi pemilik RFQ via `repo.findRfqByQuestionId` (src/modules/rfq/service.ts, repo.ts). 11 unit test baru; suite 88 test lulus.
- **Belum diperbaiki (temuan audit)**: F4 login tanpa cek status akun (SUSPENDED bisa masuk, sesi lama tak diputus); F5 `uploadDocumentAction` menerima organizationId dari formData client; F6 reset token plaintext + console.log + dikembalikan service.
- **Redesain Homepage Publik R3 (PBI-107) Selesai 100%** (digabung dari main):
  - **PublicLayout terpisah dari AppShell**: Route group `(public)` memiliki `PublicLayout` sendiri dengan navbar atas sticky 64px dan footer — tanpa sidebar.
  - **12 komponen landing** dibuat di `src/components/landing/`: `AnnouncementBar`, `PublicNavbar` (dengan `NavDropdown` dan `MobileSheet`), `Hero`, `TrustStrip`, `PartnerWall`, `UseCases`, `FeatureTabs`, `TwoPaths`, `HowItWorks`, `Resources`, `CTABand`, `PublicFooter`.
  - **Desain industrial modern** konsisten dengan DESIGN_SYSTEM.md: putih `#FFFFFF`, aksen `#2862E0`, dua pita gelap `#0E1422` (hero + footer), border `#E5E7EB`, radius control 4px, panel 0px, tanpa pill/gradien/bayangan non-floating.
  - **Data contoh berlabel** "Data contoh", escrow berlabel "Dalam pengembangan".
  - **Keyboard-navigable**: dropdown navbar (Esc, panah, Tab), mobile sheet (Esc + tombol close, kunci scroll body), FeatureTabs (accordion mobile).
  - **Responsif di 6 breakpoint**: 360, 390, 768, 1024, 1280, 1440px; mobile-first; tanpa horizontal scroll.
  - Verifikasi:
    - `tsc --noEmit` → 0 error ✅
    - ESLint → exit code 0 ✅
    - Prettier → semua file landing rapi ✅
    - Vitest unit test: 77/77 passed ✅
    - E2E Playwright: diuji manual oleh user (spec di `tests/e2e/r3-public-homepage.spec.ts`)
- **Catatan lingkungan**: `pnpm run test` paralel sering OOM di Windows ini (juga terjadi di main sebelum perubahan); pakai `pnpm vitest run --fileParallelism=false`. `pnpm run lint` gagal pre-existing (folder .agents/skills kena eslint, banyak file lama tak lolos prettier) — bukan regresi perubahan ini; eslint pada src/ bersih.
- Redesain Sistem Visual R2 (Kelompok ADMIN, Kelompok INDUSTRI, & Kelompok UMKM Selesai 100%):
  - **Arah Visual & Layout Kompartemen Bergaris (Seamless 1px Hairline #E5E7EB)**:
    - Latar putih murni `#FFFFFF` di seluruh antarmuka Admin, Industri, dan UMKM, tanpa kartu mengambang (`shadow-*`), tanpa latar abu-abu/gradien, dan tanpa celah renggang (*gap*) antar-kompartemen.
    - Tiap halaman menerapkan `PageHeader` resmi di kompartemen paling atas.
    - Halaman daftar/feed memakai in-page `SearchBar` tepat di bawah header (bebas kolom pencarian di navbar).
    - Baris daftar/feed memiliki padding simetris 24px kiri-kanan dan 20px atas-bawah (`px-6 py-5`).
    - Seluruh badge status menggunakan `StatusBadge` berlatar warna solid lembut tanpa stroke (`border-0`), persegi industrial `rounded-[2px]`.
    - Eliminasi total bentuk pil/kapsul (`rounded-full` > 16px) di seluruh antarmuka (avatar kotak 4px, chip tag 2px, bilah status 2px, tab underline 2px).
  - **Penyempurnaan Navigasi & Sidebar Kelompok Admin**:
    - Seluruh anchor hash (`/admin#verifikasi`, `/admin#sengketa`, `/admin#ledger`, `/admin#konfigurasi`) diubah menjadi rute fisik riil (`/admin`, `/admin/verifikasi`, `/admin/sengketa`, `/admin/ledger`, `/admin/konfigurasi`).
    - Menggabungkan "Verifikasi Akun" dan "Verifikasi Dokumen" menjadi **1 halaman terpadu**: `/admin/verifikasi`.
    - Logika `isActive` single-active terverifikasi: **tepat hanya 1 item menu yang aktif/ter-highlight** saat membuka rute admin mana pun.
  - **Kelompok Halaman Admin yang Ditransformasi & Ditambahkan**:
    1. `/admin` (Dashboard Administrator - Command Center)
    2. `/admin/verifikasi` (Pusat Verifikasi Akun & Dokumen Legalitas)
    3. `/admin/sengketa` (Mediasi Sengketa & Penjaminan Mutu QC)
    4. `/admin/ledger` (Buku Besar Escrow & Rekonsiliasi Komisi Platform)
    5. `/admin/konfigurasi` (Konfigurasi Master Data & Scoring)
  - **Verifikasi & Tangkapan Layar (Screenshots)**:
    - E2E Playwright `tests/e2e/admin-redesign.spec.ts` (5 tests) lulus 100%.
    - E2E Playwright `tests/e2e/industri-redesign.spec.ts` (8 tests), `tests/e2e/umkm-redesign.spec.ts` (4 tests), dan lainnya tetap lulus 100%.
    - Unit test Vitest: 77 tests lulus 100% (13 test files).
    - Typecheck (`tsc --noEmit`): 0 error.
    - Lint (`eslint` & `prettier --check`): Bersih tanpa error.

### Eksekusi change_after_demo.md — item Major (2026-12-18)
- **Item 2 (bug proporsi) SELESAI**: `splitIntoLotsProportional` ditambahkan di `src/modules/rfq/lot-rules.ts` (bagi per ukuran merata, sisa ke lot awal — semantik dikonfirmasi user; secara matematis dekat dengan `splitIntoLots`). Tombol "Bagi sesuai proporsi" di wizard kini memanggil fungsi tersebut; "Bagi rata" tetap ke `splitIntoLots`. 6 unit test baru.
- **Item 3 (persistensi lot) SELESAI**: `lots` kini tervalidasi di `createOrUpdateRfqSchema` (wajib terisi saat LOT + invarian R-02; ditolak saat TUNGGAL), diteruskan service → repo; `createRfqWithItems` kini memakai `db.$transaction` dan membuat `RfqLot` + `RfqLotSize` (merujuk item pertama). 4 unit test baru (`service.lots.test.ts`). Catatan: wizard sudah sejak awal mengirim `lots` di payload; guard schema menolak TUNGGAL+lots.
- **Item 4 (UI UMKM lot) SELESAI**: tab "Lot" (hanya mode LOT) di `RfqDetailClient.tsx` menampilkan tabel qty per ukuran tiap lot + kartu "Standar Acuan Bersama" (golden sample, konsistensi bahan, toleransi dimensi, acuan warna, AQL, kebijakan harga antar-lot). `findRfqById`/`findRfqByNumber` kini include `lots.sizes`.
- **Verifikasi**: 130/130 unit test lulus, typecheck 0 error, eslint src/ bersih. Commit: f40b668, 768fdba, d2f37c1.
- **Tersisa (Minor, tunggu demo selesai)**: item 1 & 5 (feedback tombol bagi), item 6 (angka semu direktori UMKM).

### PBI-151/PBI-152 (T11/T12)
- **Ditambahkan:** model Prisma `QuotationShortlist` dan `SampleRequest`, relasi penawaran-RFQ-organisasi UMKM, rules skor evaluasi, validasi award lot/sampel, dan transisi status sampel.
- **Ditambahkan:** action server untuk shortlist, penetapan pemenang, pengiriman sampel, dan keputusan sampel dengan otorisasi sesi.
- **UI:** halaman evaluasi industri kini mengambil data penawaran real milik industri; halaman `/industri/sampel` dan `/umkm/sampel` terpasang pada navigasi.
- **Validasi:** Prisma client berhasil digenerate, Vitest 11/11 pada tes aturan terkait hijau, typecheck 0 error, lint direktori terkait hijau.
- **Database:** `prisma db push` berhasil sinkron dengan Neon; tabel `quotation_shortlists` dan `sample_requests` tersedia. Skrip `scripts/verify-pbi151-152-db.ts` berhasil membaca: 0 shortlist, 0 permintaan sampel, 0 quotation lot, dan 0 RFQ lot pada database saat ini.
- **Deployment:** ditambahkan `postinstall: prisma generate` dan build `prisma generate && next build` agar generated Prisma client selalu memuat model PBI-151/PBI-152 pada build fresh Vercel. Build lokal berhasil melewati compile dan pemeriksaan TypeScript; Next.js 16.4.3 kemudian memunculkan security nudge untuk upgrade versi.

## Sedang dikerjakan
| Tugas (ID Jira / FR) | Branch | Sudah | Tersisa | File yang disentuh |
|---|---|---|---|---|
| Redesain Homepage Publik R3 (PBI-107) | `feat/redesign-ui(PBI-107)` | PublicLayout, 12 komponen landing, E2E spec, update docs | E2E test manual oleh user | `src/app/(public)/page.tsx`, `src/app/(public)/layout.tsx`, `src/components/landing/*`, `src/components/layout/PublicLayout.tsx`, `src/components/layout/AppShell.tsx`, `src/app/(admin|industri|umkm)/layout.tsx`, `tests/e2e/r3-public-homepage.spec.ts`, `docs/design/DESIGN_SYSTEM.md`, `docs/HANDOFF.md` |

## Selesai (terbaru di atas)
- **Redesain R3 Homepage Publik RantaiNaik**: PublicLayout navbar atas, 12 komponen landing, keyboard-navigable, responsif 6 breakpoint. Typecheck 0 error, ESLint bersih, 77 unit test passed.
- Redesain R2 Admin: `PageHeader`, `SearchBar`, halaman-halaman `/admin/*` terpadu, E2E tests admin.
- Redesain R2 Industri: Kompartemen 1px, RFQ catalog, evaluasi penawaran, direktori UMKM, order & escrow, profil legalitas.
- Redesain R2 UMKM: Kompartemen bergaris 1px, RFQ search, penawaran saya, profil UMKM.
- Pengujian visual otomatis Playwright e2e 1280px dan 390px (36 screenshot tersimpan di direktori artefak).
- Verifikasi 0 elemen rounded-full, 0 horizontal scroll, kelulusan 100% tes regresi (77 unit tests).
- Redesain Sistem Visual R1 (PBI-107): Token, komponen dasar, shell layout desktop & mobile, beranda 2-kolom, auth.

## Berikutnya (1-3 langkah konkret)
1. Terapkan komponen baru ke RFQ Wizard 10 Langkah Industri (`/industri/rfq/baru`).
2. Persiapan pengujian integrasi lintas-peran (Industri membuat RFQ → UMKM menawar → Admin kurasi/mediasi → Escrow rilis).
3. Evaluasi performa dan persiapan demo Sprint 2.

## Catatan teknis penting
- Akun uji coba lokal (password default: `Password123`):
  - Admin: `admin@rantainaik.id`
  - Industri: `industri@nusantara.id`
  - UMKM (Verified): `umkm@karyamandiri.id`
  - UMKM (Pending): `umkm.pending@sinar.id`
- Testing:
  - Unit test: `pnpm run test` (Vitest, 77 tests passing)
  - E2E test Admin: `npx playwright test tests/e2e/admin-redesign.spec.ts` (5 tests passing)
  - E2E test Regresi: `npx playwright test tests/e2e/config.spec.ts tests/e2e/documents-verification.spec.ts` (9 tests passing)
  - E2E test R3 Homepage: `npx playwright test tests/e2e/r3-public-homepage.spec.ts` (manual oleh user)
  - Lint & Typecheck: `pnpm run lint` & `pnpm run typecheck` (0 error)
- pnpm path di sandbox: `$env:PATH = "C:\Program Files\nodejs;C:\Users\rahma\AppData\Roaming\npm;" + $env:PATH`
- Playwright webServer butuh bypass sandbox (Next.js dev server tidak reachable dari sandbox).
- Chromium Playwright terinstall di `C:\Users\rahma\AppData\Local\ms-playwright\chromium_headless_shell-1248`.
