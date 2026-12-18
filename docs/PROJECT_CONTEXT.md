# PROJECT CONTEXT: RantaiNaik

> Dokumen konteks teknis dan bisnis menyeluruh mengenai kondisi aktual repositori **RantaiNaik** (branch `main`, commit `f2ba67c` — *Merge PR #12 `feat/pbi-137-139-lot-matching-quotation`*).

---

## 1. Ringkasan Eksekutif & Ruang Lingkup

**RantaiNaik** adalah platform web pengadaan tekstil B2B (model *broker*) bertema **SDG 9** yang menghubungkan perusahaan industri/pembeli dengan UMKM konveksi terverifikasi melalui:
- **RFQ (Request for Quotation)** berbasis item tekstil (mode alokasi `TUNGGAL` atau `LOT`).
- **Penawaran terstruktur** dan *matching* berbasis aturan (*rule-based*).
- **Industrial Readiness Score** (skor kesiapan 0–100 dalam 4 tier) dan *gap analysis*.
- **Escrow** (simulasi *ledger* internal) dan **mediasi sengketa**.

**Batasan Fase 1:** Fokus pada *core business* — **tanpa ML/AI** dan **tanpa integrasi pembayaran uang sungguhan**.

---

## 2. Tech Stack & Tooling

Berdasarkan `package.json`:

| Kategori | Teknologi / Paket | Versi |
|---|---|---|
| **Framework & Runtime** | Next.js (App Router, Turbopack dev) | `16.4.3` |
| **UI Library** | React & React DOM | `19.3.0` |
| **Bahasa** | TypeScript | `^5` |
| **Styling** | Tailwind CSS + `class-variance-authority` + `clsx` + `tailwind-merge` | `^4` |
| **Ikon** | `lucide-react` | `^1.61.0` |
| **Database & ORM** | PostgreSQL + Prisma (`@prisma/client`, `prisma`) | `^6.19.3` |
| **Autentikasi & RBAC** | Auth.js (`next-auth`) + `bcryptjs` | `5.0.0-beta.32` |
| **Validasi** | Zod | `^4.6.7` |
| **Unit Testing** | Vitest + Testing Library (`@testing-library/react`, `jsdom`) | `^5.0.5` |
| **E2E Testing** | Playwright | `^1.64.1` |
| **Lint & Format** | ESLint (`^9`) + Prettier (`^3.9.10`) + `prettier-plugin-tailwindcss` | — |
| **Package Manager** | `pnpm` (v12.15.0) | — |

### Perintah Utama (`package.json`)
- `pnpm run dev` — Menjalankan Next.js dev server (`next dev --turbopack`)
- `pnpm run lint` — `eslint . && prettier --check .`
- `pnpm run typecheck` — `tsc --noEmit`
- `pnpm run test` — `vitest run`
- `pnpm run test:e2e` — `playwright test`
- `pnpm run db:generate` / `pnpm exec prisma db push` / `pnpm run db:seed` — Generate Prisma Client, sinkronisasi skema DB, dan *seeding* PostgreSQL *(folder `prisma/migrations/` belum digunakan)*

---

## 3. Arsitektur Kode & Konvensi

Pola arsitektur yang diterapkan adalah **monolit modular** di atas Next.js App Router:

```text
Route Handler / Server Action (tipis, validasi Zod)
  └── Service (src/modules/<modul>/service.ts)
        ├── Pure Rules (src/modules/<modul>/rules.ts — tanpa I/O & DB, wajib unit test)
        └── Repository (src/modules/<modul>/repo.ts — satu-satunya akses Prisma)
              └── PostgreSQL
```

### Struktur Direktori Utama
- `src/app/` — Rute Next.js dikelompokkan berdasarkan peran: `(public)`, `(industri)`, `(umkm)`, `(admin)`, serta `api/` (`/api/auth/[...nextauth]`, `/api/documents/[id]/file`).
- `src/modules/` — 10 modul domain bisnis: `admin`, `audit`, `auth`, `capabilities`, `documents`, `matching`, `organizations`, `quotations`, `readiness`, `rfq`.
- `src/components/ui/` — Komponen UI dasar (`button`, `input`, `select`, `checkbox`, `badge`, `tabs`, `table`, `dialog`, `tooltip`, `panel`, `page-header`, `card`).
- `src/components/layout/` — `AppShell`, `AppSidebar`, `AppHeader`, `PublicLayout`.
- `src/components/landing/` — 14 file (`12` komponen landing + `NavDropdown`, `MobileSheet`, `index.ts`) untuk homepage publik R3.
- `src/components/domain/` — Komponen terikat domain (`AuthNavButtons`, `DocumentUploadSection`, `OrganizationProfileForm`, `RoleNavLinks`, `SessionProviderWrapper`).
- `src/config/navigation.ts` — Konfigurasi item navigasi terpusat per peran (`INDUSTRY`, `UMKM`, `ADMIN`, `PUBLIC`).
- `src/lib/` — Infrastruktur bersama: `auth.config.ts` (Edge middleware), `auth.ts` (server Auth.js), `db.ts`, `storage.ts`, `email.ts`, `utils.ts`.
- `src/jobs/` — Job terjadwal (saat ini `certificateExpiryJob.ts`).
- `prisma/` — `schema.prisma` dan `seed.ts` (sinkronisasi menggunakan `prisma db push`).
- `tests/e2e/` — Suite Playwright E2E (13 file spec, 63 test case + `fixtures/`).
- `docs/` — Dokumentasi produk & teknis (`HANDOFF.md`, `DECISIONS.md`, `ARCHITECTURE.md`, `PROJECT_CONTEXT.md`, `TESTING_GUIDE.md`, `spec/`, `design/`).

### Konvensi Data & Keamanan
- **Uang:** Disimpan sebagai integer rupiah (`BigInt` / `Int`), tanpa *floating-point*.
- **Tanggal:** Disimpan UTC di PostgreSQL, ditampilkan dalam zona waktu `Asia/Jakarta`.
- **Konfigurasi Dinamis:** Bobot skor, persentase komisi, batas lot, dan jendela waktu dibaca dari tabel `scoring_configs` dan `platform_configs`, bukan *hard-coded*.
- **Bahasa:** Kode, simbol, dan variabel berbahasa Inggris; teks antarmuka pengguna (UI) berbahasa Indonesia.

---

## 4. Desain Database (`prisma/schema.prisma`)

### A. Enum yang Terdefinisi
- `Role`: `INDUSTRY | UMKM | ADMIN`
- `AccountStatus`: `PENDING | VERIFIED | SUSPENDED`
- `OrgType`: `INDUSTRY | UMKM | PLATFORM`
- `VerificationStatus`: `PENDING | VERIFIED | REJECTED | SUSPENDED`
- `MemberRole`: `OWNER | MEMBER | ADMIN`
- `DocumentType`: `NIB | NPWP | IZIN_USAHA | FOTO_BENGKEL | AKTA | KONTAK_PIC`
- `DocumentStatus`: `PENDING | VERIFIED | REJECTED`
- `RfqCategoryType`: `SERAGAM | MERCHANDISE | MAKLON`
- `RfqVisibility`: `TERBUKA | UNDANGAN`
- `RfqAllocationMode`: `TUNGGAL | LOT`
- `RfqStatus`: `DRAFT | OPEN | CLOSED | EVALUATING | SAMPLING | AWARDED | AWARDED_PARTIAL | EXPIRED | CANCELLED`
- `RfqLotStatus`: status alokasi per lot pada RFQ mode `LOT`
- `QuotationStatus`: siklus status penawaran (`DRAFT`, `SUBMITTED`, `REVISION_REQUESTED`, `WITHDRAWN`, dll.)
- `ComplianceAnswer`: jawaban matriks kesesuaian (`SESUAI`, `ALTERNATIF`, `TIDAK_SESUAI`)
- `QuotationLotStatus`: status penawaran per lot pada mode `LOT`

### B. Tabel & Relasi yang Sudah Ada di Skema Prisma

#### 1. Autentikasi, Organisasi, & Audit
- **`users` (`User`)**: `id`, `email` (unique), `password_hash`, `role`, `status`, `failed_login_attempts`, `locked_until`, `reset_token`, `reset_token_expiry`.
- **`organizations` (`Organization`)**: Profil entitas `INDUSTRY` / `UMKM` / `PLATFORM` (`name`, `city`, `province`, `address`, `description`, `year_established`, `operator_count`, `shift_count`, `logo_url`, `pic_name`, `pic_phone`, `verification_status`).
- **`organization_members` (`OrganizationMember`)**: Relasi *many-to-many* `User` ↔ `Organization` dengan `MemberRole` (`unique(user_id, organization_id)`).
- **`documents` (`Document`)**: Dokumen legalitas & verifikasi organisasi (`type`, `file_url`, `file_name`, `file_size`, `status`, `rejection_reason`, `valid_until`).
- **`audit_logs` (`AuditLog`)**: Jejak audit *append-only* (`entity`, `entity_id`, `action`, `actor_id`, `details` JSON).

#### 2. Master Data & Konfigurasi Platform
- **`product_categories` (`ProductCategory`)**: Taksonomi produk tekstil hierarkis 2-tingkat (`parent_id` self-relation, `slug` unique).
- **`production_services` (`ProductionService`)**: Jenis layanan produksi (CMT, Full Package, Sablon, Bordir, dll.).
- **`certifications` (`Certification`)**: Master daftar sertifikasi mutu/industri.
- **`scoring_configs` (`ScoringConfig`)**: Bobot Readiness (default total 100: Legalitas 20, Kapasitas 20, Mutu 20, Rekam Jejak 20, Admin 10, Finansial 10) dan bobot Matching (default total 100: Kategori 25, Kapasitas 20, Bahan 15, Lead Time 10, Lokasi 10, Readiness 10, Reputasi 10).
- **`recommendation_rules` (`RecommendationRule`)**: Aturan rekomendasi *gap analysis* per komponen.
- **`platform_configs` (`PlatformConfig`)**: Parameter operasional (`commission_percent: 5`, `min_lots: 2`, `max_lots: 4`, `min_lot_qty: 20`, `funding_deadline_hours: 72`, `auto_confirm_material_hours: 48`, `auto_confirm_qc_days: 5`, `umkm_inactivity_grace_hours: 72`, `dispute_claim_window_days: 5`, `cancellation_fee_percent: 2`, `compensation_matrix` JSON).

#### 3. Kapabilitas UMKM & Readiness
- **`capabilities` (`Capability`)**: Kapabilitas per kategori produk (`services[]`, `materials[]`, `decorations[]`, `monthly_capacity`, `min_order_qty`, `lead_time_days`, `service_area`). Unik per `(organization_id, category_id)`.
- **`machine_assets` (`MachineAsset`)**: Inventaris mesin jahit/produksi (`machine_type`, `brand`, `quantity`, `condition`).
- **`portfolio_items` (`PortfolioItem`)**: Portofolio proyek terdahulu (`title`, `product_type`, `client_type`, `largest_order_qty`, `image_url`).
- **`org_certifications` (`OrgCertification`)**: Kepemilikan sertifikasi oleh organisasi beserta `valid_until` dan `document_url`.
- **`readiness_snapshots` (`ReadinessSnapshot`)**: Riwayat hasil perhitungan Readiness (`total_score`, `tier`, `component_scores` JSON, `calculated_at`).

#### 4. Pengadaan / RFQ
- **`rfqs` (`Rfq`)**: Header RFQ (`rfq_number` unique, `industry_org_id`, `title`, `category_type`, `visibility`, `allocation_mode`, `max_lots_per_umkm`, parameter sampel, `qa_deadline`, `quotation_deadline`, `target_delivery_date`, `delivery_location`, `indicative_budget` BigInt, `hide_budget`, `evaluation_weights` JSON, `status`).
- **`rfq_items` (`RfqItem`)**: Spesifikasi item pakaian (`name`, `fabric_type`, `gsm_min`, `gsm_max`, `color`, `material_provided_by_buyer`, `tech_pack_url`, `reference_photo_url`, `construction_notes`, `decoration_type`, `dimension_tolerance`, `aql_standard`, `need_lab_test`, `total_quantity`).
- **`rfq_item_sizes` (`RfqItemSize`)**: Rincian kuantitas per ukuran (`size`, `quantity`).
- **`rfq_requirements` (`RfqRequirement`)**: Syarat wajib atau nilai tambah (`type`, `description`, `is_mandatory`).
- **`rfq_questions` (`RfqQuestion`)**: Pertanyaan anonim dari UMKM (`asker_org_id`) dan jawaban pembeli.
- **`rfq_addendums` (`RfqAddendum`)**: Perubahan resmi pasca-terbit bernomor urut (`unique(rfq_id, addendum_number)`).
- **`rfq_invitations` (`RfqInvitation`)**: Daftar UMKM yang diundang pada RFQ mode `UNDANGAN`.
- **`rfq_lots` (`RfqLot`)** & **`rfq_lot_sizes` (`RfqLotSize`)**: Pembagian RFQ mode `LOT` menjadi 2–4 lot beserta rincian ukuran per lot dan statusnya (`PBI-137` / `PBI-140`).

#### 5. Matching & Penawaran (Quotations — `PBI-138` & `PBI-139`)
- **`match_events` (`MatchEvent`)**: Pencatatan hasil *ranking* kandidat UMKM oleh `MatchingProvider` beserta skor dan alasan kecocokan.
- **`quotations` (`Quotation`)**: Header penawaran UMKM untuk suatu RFQ (termasuk status, versi, dan total harga integer rupiah).
- **`quotation_items` (`QuotationItem`)**: Harga satuan dan rincian penawaran per item RFQ.
- **`quotation_extra_costs` (`QuotationExtraCost`)**: Biaya tambahan dinamis (misal pengiriman, sampel, bordir tambahan).
- **`quotation_compliances` (`QuotationCompliance`)**: Matriks kesesuaian spesifikasi & persyaratan wajib (`ComplianceAnswer`).
- **`quotation_lots` (`QuotationLot`)**: Penawaran per lot untuk RFQ mode `LOT` (lot yang dipilih, harga, kapasitas, sumber bahan, dan status `QuotationLotStatus`).

#### 6. Tabel yang Belum Ada di Skema Prisma (Tahap Lanjutan)
Model untuk **SampleRequest**, **Order / SubOrder / Milestone**, **EscrowLedger**, **Dispute**, **Payout**, **Review**, dan **Notification** belum ditambahkan ke `prisma/schema.prisma`.

---

## 5. Logika Bisnis & Aturan Domain yang Sudah Berjalan

### A. Autentikasi, Verifikasi, & Otorisasi (`auth`, `organizations`, `documents`, `admin`)
- **BR-01 (Gerbang Verifikasi):** Hanya organisasi berstatus `VERIFIED` yang diizinkan memposting RFQ atau mengajukan penawaran. Akun baru berstatus `PENDING` sampai Admin memverifikasi dokumen minimum (`isMinimumDocsMet`).
- **RBAC Server-Side:** Setiap Server Action & Page memeriksa sesi dan peran (`INDUSTRY`, `UMKM`, `ADMIN`).
- **Pemisahan Edge Auth (`D-009`):** `src/lib/auth.config.ts` digunakan oleh middleware Edge, sedangkan `src/lib/auth.ts` menangani *hashing* password dan akses database di runtime Node.js.
- **Audit Log:** Perubahan status verifikasi akun/dokumen dan konfigurasi platform dicatat *append-only* ke `audit_logs`.

### B. Kapabilitas UMKM (`capabilities`)
- Validasi bahwa `minOrderQty <= monthlyCapacity` (`validateCapability`).
- Kalkulasi kelengkapan profil (`profileCompleteness`) dan job pengecekan kedaluwarsa sertifikat (`runCertificateExpiryCheckJob`).

### C. Industrial Readiness Score & Gap Analysis (`readiness`)
- **6 Komponen Penilaian (`computeReadiness`):**
  1. `A` — Legalitas (bobot default 20)
  2. `B` — Kapasitas & Fasilitas (bobot default 20)
  3. `C` — Mutu & Standar (bobot default 20)
  4. `D` — Rekam Jejak (bobot default 20)
  5. `E` — Administrasi (bobot default 10)
  6. `F` — Kesiapan Finansial (bobot default 10)
- **Aturan Penilaian (Spec 7.7):**
  - Item terverifikasi (`VERIFIED`) bernilai **100%**.
  - Item dinyatakan sendiri (`DECLARED`) bernilai **50%**.
  - Item kedaluwarsa (`EXPIRED`) atau belum terpenuhi (`UNMET`) bernilai **0%**.
  - UMKM baru tanpa riwayat transaksi pada komponen Rekam Jejak mendapat **nilai awal 50%** agar tidak terhukum sebelum mendapat order pertama.
- **4 Tier Status:** `TAHAP_AWAL` (*Tahap Awal*), `BERKEMBANG` (*Berkembang*), `SIAP_KEMITRAAN` (*Siap Kemitraan*), `SIAP_INDUSTRI` (*Siap Industri*).
- **Gap Analysis (`recommendNextSteps`):** Menghasilkan prioritas langkah tercepat untuk naik tier berdasarkan `RecommendationRule`.
- **Auto-Snapshot:** Dihitung ulang dan disimpan ke `readiness_snapshots` saat verifikasi dokumen atau pembaruan kapabilitas.

### D. Pengadaan / RFQ (`rfq`)
- **R-01 (Kelengkapan Item):** Minimal 1 item; bahan dan kuantitas `> 0` wajib diisi; minimal 1 lampiran referensi atau tech pack; kategori `MAKLON` wajib melampirkan `techPackUrl`.
- **R-02 (Konsistensi Ukuran):** Tidak boleh ada kuantitas ukuran negatif, dan `totalQuantity` item **harus sama dengan jumlah seluruh rincian ukuran**.
- **R-03 (Jadwal):** `quotationDeadline` minimal `N` hari (default 3 hari) setelah waktu terbit; `qaDeadline` (jika ada) harus sebelum `quotationDeadline`; `targetDeliveryDate` harus setelah `quotationDeadline`.
- **R-04 (Addendum):** Perubahan langsung hanya diizinkan saat status `DRAFT` (`canEditRfqDirectly`). Setelah terbit, perubahan hanya sah melalui `RfqAddendum` bernomor urut.
- **R-05 (Pembatalan):** Status terminal (`AWARDED`, `AWARDED_PARTIAL`, `EXPIRED`, `CANCELLED`) tidak bisa dibatalkan; pembatalan wajib menyertakan `cancelReason` minimal 5 karakter.
- **R-06 (Visibilitas):** RFQ `TERBUKA` dapat diakses semua pihak; RFQ `UNDANGAN` hanya dapat diakses oleh organisasi pengirim dan UMKM yang ada di `rfq_invitations`.
- **Q-04 (Tanya Jawab Anonim):** Identitas UMKM penanya disembunyikan dari sesama UMKM.
- **State Machine RFQ (`transitionRfqStatus`):**
  - `DRAFT` → `OPEN`
  - `OPEN` → `CLOSED` | `EXPIRED` (ditolak jika sudah ada penawaran masuk)
  - `CLOSED` → `EVALUATING`
  - `EVALUATING` → `SAMPLING` | `AWARDED` | `AWARDED_PARTIAL`
  - `SAMPLING` → `AWARDED` | `AWARDED_PARTIAL`
  - Status `DRAFT`..`SAMPLING` dapat masuk ke `CANCELLED` dengan alasan valid.
- **Ownership Check (`ownership.ts`):** `canViewIndustryRfq` memastikan detail RFQ di portal industri hanya bisa dibuka/dijawab oleh organisasi industri pemiliknya.
- **Alokasi Lot & Standar Acuan Bersama (`lot-rules.ts` — `PBI-140`, `PBI-141`):**
  - `splitIntoLots(sizes, lotCount)`: membagi total ukuran item ke 2–4 lot tanpa bilangan pecahan sambil menjaga total per ukuran dan total keseluruhan tetap seimbang secara global (teruji dengan fixture RFQ-0008: 200 kemeja → 4 lot masing-masing 50 pcs).
  - `validateLotAllocation` (`R-08`..`R-12`): menolak jumlah lot di luar batas konfigurasi (`minLots`–`maxLots`), menolak qty lot di bawah minimum, memvalidasi `maxLotsPerUmkm`, mewajibkan aturan konsistensi bahan & standar acuan bersama, serta memberi saran (bukan error) jika total qty masih dapat dipenuhi 1 UMKM.

### E. Rule-Based Matching (`matching` — `PBI-143`, Spec 7.6)
- **`RuleBasedMatchingProvider` (`src/modules/matching/rules.ts` & `service.ts`):**
  - **Tahap A (8 Filter Wajib):** Memfilter kandidat berdasarkan status `VERIFIED`, kapabilitas kategori/layanan, kapasitas bulanan mencukupi, `MOQ <= qty`, penguasaan dekorasi, penguasaan bahan (dikecualikan bila CMT / bahan disediakan pembeli), sertifikasi wajib berlaku, dan cakupan area layanan.
  - **Tahap B (Skor 0–100 & Tie-Break):** Menghitung skor tertimbang dari 7 komponen sesuai `ScoringConfig` di DB (UMKM tanpa riwayat transaksi memakai nilai netral `5` pada reputasi), *tie-break* berdasarkan Readiness lalu waktu respons, dan dukungan evaluasi per lot (`matchedLotNames`) untuk mode `LOT`.

### F. Penawaran / Quotations (`quotations` — `PBI-146`, `PBI-147`, `PBI-149`, Spec 7.4)
- **Aturan `Q-01`..`Q-11` (`src/modules/quotations/rules.ts`):**
  - Kalkulasi total harga integer rupiah (`item × qty + biaya tambahan`).
  - Matriks kesesuaian (*compliance percentage*): menolak jawaban `TIDAK_SESUAI` pada syarat wajib.
  - Penolakan otomatis setelah tenggat (`BR-12` / `Q-05`).
  - Lead time melewati target & komitmen kapasitas `> 100%` menghasilkan **peringatan**, bukan penolakan (`Q-06`, `Q-08`).
  - Mode `LOT`: menolak penawaran yang melebihi `maxLotsPerUmkm`.
  - Kerahasiaan antar-UMKM (`BR-02` / `Q-04`): UMKM lain dilarang membaca penawaran milik UMKM kompetitor.

---

## 6. Rute & Sistem Desain UI

### A. Sistem Desain Visual (`docs/design/DESIGN_SYSTEM.md`)
- **Arah Visual:** *Modern Industrial Kompartemen Bergaris* — latar `#FFFFFF`, kompartemen dipisah garis 1px `#E5E7EB` tanpa celah/bayangan kartu, teks `#0E1422` & `#5B6475`, aksen `#2862E0` (hover `#2858B8`), pita gelap `#0E1422` untuk hero/footer publik.
- **Aturan Bentuk:** Radius `4px` untuk kontrol (`Button`, `Input`), `0px` untuk panel bersambung, `2px` untuk `Badge` persegi tanpa border stroke. **Dilarang bentuk pil (`rounded-full`)**. Tab memakai gaya garis bawah 2px.
- **Tipografi:** `Geist` (judul), `Inter` (isi), `Geist Mono` (ID, nomor RFQ, label kapital, angka `tabular-nums`).

### B. Daftar Rute Aktif (`src/app/`)
- **Publik & Auth (`(public)` — menggunakan `PublicLayout` / mandiri):**
  - `/` (Homepage R3 dengan 12 komponen *landing* responsif)
  - `/login`, `/register`, `/verifikasi-pending`, `/reset-password`
- **Portal Industri (`(industri)` — `AppShell` + `AppSidebar`):**
  - `/industri` (Dashboard), `/industri/rfq` (Daftar RFQ), `/industri/rfq/baru` (Wizard 10 Langkah — sudah mendukung pilihan mode `LOT` & tombol *Bagi rata* pada Langkah 4), `/industri/rfq/[id]` (Detail, Q&A, Addendum), `/industri/mitra` (Direktori UMKM), `/industri/penawaran` *(baseline UI — belum terhubung penuh ke tabel `quotations`)*, `/industri/order` *(baseline UI)*, `/industri/profil`
- **Portal UMKM (`(umkm)` — `AppShell` + `AppSidebar`):**
  - `/umkm` (Dashboard), `/umkm/rfq` (Eksplorasi RFQ), `/umkm/rfq/[id]` (Detail & Q&A), `/umkm/readiness` (Skor Kesiapan & Gap Analysis), `/umkm/penawaran` *(baseline UI — belum terhubung penuh ke tabel `quotations`)*, `/umkm/profil` (Profil, Kapabilitas, Mesin, Portofolio, Sertifikasi)
- **Portal Admin (`(admin)` — `AppShell` + `AppSidebar`):**
  - `/admin` (Command Center), `/admin/verifikasi` (Verifikasi Akun & Dokumen terpadu), `/admin/sengketa` *(baseline UI)*, `/admin/ledger` *(baseline UI)*, `/admin/konfigurasi` (Master Data & Bobot Scoring)

---

## 7. Status Keamanan, Testing, & Langkah Berikutnya

### Temuan Audit Keamanan (dari `docs/HANDOFF.md`)
- **Sudah diperbaiki (F1–F3):**
  - `F1`: Guard `ADMIN` pada `verifyUserAction` & `suspendUserAction` (`src/modules/auth/actions.ts`).
  - `F2`: *Ownership check* pada halaman detail RFQ industri (`canViewIndustryRfq`).
  - `F3`: Verifikasi pemilik RFQ sebelum menjawab Q&A (`findRfqByQuestionId` di `src/modules/rfq/service.ts`).
- **Belum diperbaiki (F4–F6):**
  - `F4`: Login belum memblokir akun berstatus `SUSPENDED` dan belum memutus sesi lama.
  - `F5`: `uploadDocumentAction` masih membaca `organizationId` dari `formData` client.
  - `F6`: Token reset password masih disimpan plaintext, dicetak dengan `console.log`, dan dikembalikan oleh service.

### Cakupan Testing Saat Ini (Rincian lengkap di `docs/TESTING_GUIDE.md`)
- **Unit Test (Vitest):** **19 file, 115 unit test** (77 suite awal + 11 test audit keamanan F1–F3 + 27 test baru PBI-137 s.d. PBI-139 untuk `lot-rules`, `matching`, dan `quotations`). *Catatan lingkungan: pada perangkat dengan RAM terbatas, gunakan `pnpm vitest run --fileParallelism=false`.*
- **E2E Test (Playwright):** **13 file spec, 63 test case** di `tests/e2e/` mencakup `auth`, `capabilities`, `config`, `documents-verification`, `readiness`, `rfq`, `shell`, `design-system`, `admin-redesign`, `industri-redesign`, `umkm-redesign`, `umkm-navigation-features`, dan `r3-public-homepage`.
- **Catatan Sinkronisasi E2E:**
  - `tests/e2e/shell.spec.ts` dan test pertama di `tests/e2e/design-system.spec.ts` perlu diperbarui karena teks/layout Homepage R3 sudah berubah (digantikan `r3-public-homepage.spec.ts`).
  - `tests/e2e/r3-public-homepage.spec.ts` masih memakai path Windows hardcoded untuk menyimpan screenshot.
  - Fitur baru PBI-137 s.d. PBI-139 (Lot Wizard, Matching, Quotations) baru tercakup oleh unit test dan belum memiliki spec E2E Playwright.
- **CI (`.github/workflows/ci.yml`):** Menjalankan otomatis `db:generate`, `lint`, `typecheck`, `test`, dan `build` pada `push`/`pull_request`.

### Prioritas Kerja Berikutnya
1. Menuntaskan temuan keamanan **F4–F6**.
2. Menghubungkan UI penuh untuk **Matching** (`P14`/`P15`) dan **Quotations** (`P8`/`P9`, termasuk mode `LOT` dan 1 putaran revisi `BR-03`) ke tabel `match_events` & `quotations*` yang sudah ada di Prisma, serta menambahkan E2E test-nya.
3. Menyinkronkan 2 spec E2E lama (`shell.spec.ts`, `design-system.spec.ts`) dengan Homepage R3 dan memperbaiki path screenshot lintas OS di `r3-public-homepage.spec.ts`.
4. Mengimplementasikan modul transaksi Fase 1 berikutnya ke Prisma & backend: **Sampling**, **Orders & Milestones**, **EscrowProvider** (*append-only idempotent ledger*), **Disputes**, **Payouts**, dan **Reviews**.
