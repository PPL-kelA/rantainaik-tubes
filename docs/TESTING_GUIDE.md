# TESTING GUIDE & TEST CASE CATALOG: RantaiNaik

> Dokumentasi menyeluruh mengenai strategi pengujian, cara eksekusi, lokasi bukti pengujian (*test evidence*), serta katalog detail seluruh **Unit Test (19 file, 115 test case)** dan **End-to-End Test (13 file, 63 test case)** pada repositori **RantaiNaik** (branch `main`, commit `f2ba67c`).

---

## 1. Strategi & Piramida Pengujian

Pengembangan RantaiNaik menerapkan 4 lapisan verifikasi otomatis yang dijalankan sebelum *merge* (dan sebagian divalidasi otomatis oleh GitHub Actions pada `.github/workflows/ci.yml`):

| Lapisan | Jenis Pengujian | Alat (*Tool*) | Perintah | Status di CI |
|---|---|---|---|---|
| 1 | **Linting & Formatting** | ESLint + Prettier | `pnpm run lint` | Wajib lulus |
| 2 | **Static Type Checking** | TypeScript (`tsc --noEmit`) | `pnpm run typecheck` | Wajib lulus |
| 3 | **Unit Testing** | Vitest + jsdom | `pnpm run test` | Wajib lulus |
| 4 | **End-to-End (E2E) & Visual** | Playwright (Chromium) | `pnpm run test:e2e` | Dijalankan lokal / manual |

---

## 2. Prasyarat & Cara Menjalankan Pengujian

### A. Persiapan Database & Data Awal (Wajib untuk E2E)
Beberapa skenario E2E mengubah status akun, dokumen, atau RFQ di database. Sebelum menjalankan suite E2E secara penuh, pastikan skema dan data awal tersinkronisasi:

```bash
pnpm install
pnpm run db:generate
pnpm exec prisma db push
pnpm run db:seed
```

### B. Akun Uji Coba Hasil `db:seed`
Password default seluruh akun uji: `Password123`

| Peran | Email | Status Akun |
|---|---|---|
| **Admin** | `admin@rantainaik.id` | `VERIFIED` |
| **Industri** | `industri@nusantara.id` | `VERIFIED` |
| **UMKM (Terverifikasi)** | `umkm@karyamandiri.id` | `VERIFIED` |
| **UMKM (Menunggu Verifikasi)** | `umkm.pending@sinar.id` | `PENDING` |

### C. Perintah Eksekusi Testing

1. **Menjalankan seluruh Unit Test (Vitest):**
   ```bash
   pnpm run test
   ```
   *(Jika terjadi OOM/kehabisan memori saat paralel, gunakan mode sekuensial:)*
   ```bash
   pnpm vitest run --fileParallelism=false
   ```

2. **Menjalankan seluruh E2E Test (Playwright):**
   ```bash
   pnpm run test:e2e
   ```

3. **Menjalankan E2E Test tertentu + menghasilkan laporan HTML sebagai bukti:**
   ```bash
   pnpm exec playwright test tests/e2e/auth.spec.ts tests/e2e/rfq.spec.ts --reporter=html
   pnpm exec playwright show-report
   ```

4. **Menjalankan verifikasi kualitas kode (Lint + Typecheck + Build):**
   ```bash
   pnpm run lint
   pnpm run typecheck
   pnpm run build
   ```

---

## 3. Katalog Lengkap Unit Test (`src/**/*.test.ts`)

Total: **19 file test**, **115 test case** mencakup seluruh aturan bisnis murni (`rules.ts`), validasi service, keamanan (audit F1–F3), dan utilitas.

### 3.1 Autentikasi, RBAC & Keamanan Akun (`F1`, `BR-01`)
**File:** `src/modules/auth/rules.test.ts` (9 test) & `src/modules/auth/actions.security.test.ts` (4 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-AUTH-01` | RBAC Guards | `hasRequiredRole` mencocokkan peran yang diizinkan | RBAC | Mengembalikan `true` bila peran termasuk dalam daftar izin |
| `UT-AUTH-02` | RBAC Guards | `requireRole` dipanggil dengan peran tidak diizinkan | RBAC | Melempar `AuthError` dengan kode `FORBIDDEN_ROLE` |
| `UT-AUTH-03` | BR-01 Guard | `isAccountVerified` pada status `VERIFIED` vs lainnya | `BR-01` | Mengembalikan `true` hanya untuk status `VERIFIED` |
| `UT-AUTH-04` | BR-01 Guard | `requireVerified` pada status `PENDING` atau `SUSPENDED` | `BR-01` | Melempar `AuthError` |
| `UT-AUTH-05` | BR-01 Guard | `canPostRfq` untuk kombinasi peran dan status | `BR-01` | `true` hanya untuk `INDUSTRY` berstatus `VERIFIED` |
| `UT-AUTH-06` | BR-01 Guard | `canSubmitQuotation` untuk kombinasi peran dan status | `BR-01` | `true` hanya untuk `UMKM` berstatus `VERIFIED` |
| `UT-AUTH-07` | Lockout | `isAccountLocked` dengan waktu `lockedUntil` di masa depan | Security | Mengembalikan `true` jika waktu kunci belum berlalu |
| `UT-AUTH-08` | Lockout | `computeFailedLogin` mencapai batas `MAX_FAILED_LOGIN_ATTEMPTS` | Security | Mengunci akun secara otomatis |
| `UT-AUTH-09` | Reset Token | `isResetTokenExpired` bila kadaluwarsa atau `null` | Security | Mengembalikan `true` (token tidak valid) |
| `UT-SEC-01` | Audit F1 | Aksi `verifyUserAction` / `suspendUserAction` tanpa login | Audit `F1` | Ditolak (unauthorized) |
| `UT-SEC-02` | Audit F1 | Aksi verifikasi/suspend akun dipanggil oleh akun `UMKM` | Audit `F1` | Ditolak (forbidden) |
| `UT-SEC-03` | Audit F1 | Aksi verifikasi/suspend akun dipanggil oleh akun `INDUSTRY` | Audit `F1` | Ditolak (forbidden) |
| `UT-SEC-04` | Audit F1 | Aksi verifikasi/suspend akun dipanggil oleh akun `ADMIN` | Audit `F1` | Diizinkan dan diproses |

### 3.2 Organisasi & Verifikasi Dokumen Legalitas
**File:** `src/modules/organizations/service.test.ts` (2 test), `src/modules/documents/rules.test.ts` (7 test), `src/modules/documents/service.test.ts` (2 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-ORG-01` | Profil Organisasi | `updateOrganizationProfile` oleh anggota sah | Spec 7.1 | Profil diperbarui dan mencatat `AuditLog` berisi diff ringan |
| `UT-ORG-02` | Profil Organisasi | `updateOrganizationProfile` oleh non-anggota & bukan admin | RBAC | Melempar error otorisasi |
| `UT-DOC-01` | Verifikasi UMKM | 4 dokumen minimum UMKM semuanya `VERIFIED` dan masih berlaku | Spec 7.1 | `isMinimumDocsMet` mengembalikan `true` |
| `UT-DOC-02` | Verifikasi UMKM | Salah satu dokumen kurang, `PENDING`, atau `REJECTED` | Spec 7.1 | `isMinimumDocsMet` mengembalikan `false` |
| `UT-DOC-03` | Verifikasi UMKM | Ada dokumen yang sudah melewati `validUntil` (kadaluwarsa) | Spec 7.1 | `isMinimumDocsMet` mengembalikan `false` |
| `UT-DOC-04` | Verifikasi Industri | `NPWP`, `KONTAK_PIC`, dan `NIB` berstatus `VERIFIED` | Spec 7.1 | `isMinimumDocsMet` mengembalikan `true` |
| `UT-DOC-05` | Verifikasi Industri | `NPWP`, `KONTAK_PIC`, dan `AKTA` (pengganti NIB) `VERIFIED` | Spec 7.1 | `isMinimumDocsMet` mengembalikan `true` |
| `UT-DOC-06` | Verifikasi Industri | Tidak memiliki `NIB` maupun `AKTA` | Spec 7.1 | `isMinimumDocsMet` mengembalikan `false` |
| `UT-DOC-07` | Verifikasi Industri | `KONTAK_PIC` hilang atau ditolak | Spec 7.1 | `isMinimumDocsMet` mengembalikan `false` |
| `UT-DOC-08` | Review Service | `reviewDocument` menyetujui dokumen hingga syarat minimum terpenuhi | Spec 7.1 | Dokumen disetujui, `AuditLog` tercatat, organisasi otomatis menjadi `VERIFIED` |
| `UT-DOC-09` | Review Service | `reviewDocument` menolak dokumen dengan alasan wajib | Spec 7.1 | Dokumen `REJECTED`, `AuditLog` tercatat, notifikasi email terkirim |

### 3.3 Konfigurasi Platform & Master Data Admin
**File:** `src/modules/admin/rules.test.ts` (7 test) & `src/modules/admin/service.test.ts` (3 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-ADM-01` | Default Values | Total bobot default Readiness | Spec 7.7 | Jumlah tepat `100` |
| `UT-ADM-02` | Default Values | Total bobot default Matching | Spec 7.6 | Jumlah tepat `100` |
| `UT-ADM-03` | Default Values | Parameter default platform (komisi, lot, jendela waktu) | Spec 7.12, P23 | Sesuai spesifikasi (komisi 5%, lot 2–4, dst.) |
| `UT-ADM-04` | Validasi | Bobot Readiness dengan jumlah != 100 | Config Rules | Ditolak dengan error validasi |
| `UT-ADM-05` | Validasi | Bobot bernilai negatif pada Readiness atau Matching | Config Rules | Ditolak dengan error validasi |
| `UT-ADM-06` | Validasi | Parameter platform dengan `maxLots < minLots` | Config Rules | Ditolak dengan error validasi |
| `UT-ADM-07` | Validasi | Komisi negatif atau biaya pembatalan `> 100%` | Config Rules | Ditolak dengan error validasi |
| `UT-ADM-08` | Admin Service | Pembaruan bobot Readiness | Audit | Tersimpan ke DB + membuat entri `AuditLog` |
| `UT-ADM-09` | Admin Service | Pembaruan parameter platform | Audit | Tersimpan ke DB + membuat entri `AuditLog` |
| `UT-ADM-10` | Admin Service | Reset bobot Readiness ke nilai default spec | Audit | Kembali ke default + membuat entri `AuditLog` |

### 3.4 Kapabilitas UMKM & Job Kedaluwarsa Sertifikat
**File:** `src/modules/capabilities/rules.test.ts` (10 test) & `src/jobs/certificateExpiryJob.test.ts` (1 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-CAP-01` | `validateCapability` | Data kapabilitas valid | Spec 7.2 | Diterima (`isValid: true`) |
| `UT-CAP-02` | `validateCapability` | Kapasitas bulanan bernilai negatif | Spec 7.2 | Ditolak |
| `UT-CAP-03` | `validateCapability` | MOQ bernilai negatif | Spec 7.2 | Ditolak |
| `UT-CAP-04` | `validateCapability` | MOQ lebih besar daripada kapasitas bulanan | Spec 7.2 | Ditolak |
| `UT-CAP-05` | `validateCapability` | `leadTimeDays < 1` | Spec 7.2 | Ditolak |
| `UT-CAP-06` | `profileCompleteness` | Profil UMKM kosong | P4 | Mengembalikan `0%` dan daftar seluruh bagian yang kurang |
| `UT-CAP-07` | `profileCompleteness` | Seluruh field profil terpenuhi | P4 | Mengembalikan `100%` dan daftar kekurangan kosong |
| `UT-CAP-08` | `checkExpiringCertificates` | Sertifikat masih berlaku lama | Spec 7.2 | Terdeteksi berstatus valid |
| `UT-CAP-09` | `checkExpiringCertificates` | Sertifikat habis masa berlaku dalam ≤ 30 hari | Spec 7.2 | Terdeteksi sebagai *expiring soon* |
| `UT-CAP-10` | `checkExpiringCertificates` | Sertifikat sudah lewat tanggal berlaku | Spec 7.2 | Terdeteksi sebagai *expired* |
| `UT-JOB-01` | Scheduled Job | `certificateExpiryJob` memindai sertifikat *expiring* & *expired* | Spec 7.2 | Mengidentifikasi sertifikat dan mencatat `AuditLog` |

### 3.5 Industrial Readiness Score & Gap Analysis
**File:** `src/modules/readiness/rules.test.ts` (7 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-RDY-01` | `computeReadiness` | Fixture skor 68 sesuai spec & Figma P5 | Spec 7.7 | Menghasilkan total skor tepat `68` |
| `UT-RDY-02` | `computeReadiness` | UMKM baru tanpa riwayat transaksi | Spec 7.7 | Komponen Rekam Jejak mendapat nilai awal `50%` + catatan penjelasan |
| `UT-RDY-03` | `computeReadiness` | Dokumen berstatus `EXPIRED` | Spec 7.7 | Memberikan `0` poin |
| `UT-RDY-04` | `computeReadiness` | Perbandingan item `DECLARED` vs `VERIFIED` | Spec 7.7 | `DECLARED` bernilai `50%`, `VERIFIED` bernilai `100%` |
| `UT-RDY-05` | `computeReadiness` | Menggunakan bobot dinamis dari DB (`ScoringConfig`) | Spec 7.7 | Perhitungan menyesuaikan bobot konfigurasi |
| `UT-RDY-06` | `computeReadiness` | Penentuan batas 4 tier kesiapan | Spec 7.7 | Menetapkan `Tahap Awal`, `Berkembang`, `Siap Kemitraan`, `Siap Industri` secara tepat |
| `UT-RDY-07` | `recommendNextSteps` | Gap analysis rekomendasi naik tier | Spec 7.8 | Mengembalikan 3 langkah tercepat berdasarkan rasio efisiensi (`points / difficulty`) |

### 3.6 RFQ Item Tunggal, Alokasi Lot, Ownership (`F2`) & Q&A (`F3`)
**File:** `src/modules/rfq/rules.test.ts` (19 test), `src/modules/rfq/lot-rules.test.ts` (9 test), `src/modules/rfq/ownership.test.ts` (4 test), `src/modules/rfq/service.security.test.ts` (3 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-RFQ-01` | Validasi RFQ | Fixture RFQ-0007 valid | `R-01`..`R-03` | Lolos seluruh validasi |
| `UT-RFQ-02` | `R-01` | RFQ tanpa item sama sekali | `R-01` | Ditolak |
| `UT-RFQ-03` | `R-01` | Item tanpa nama bahan atau kuantitas `0` | `R-01` | Ditolak |
| `UT-RFQ-04` | `R-01` | Item tanpa lampiran referensi/tech pack | `R-01` | Ditolak |
| `UT-RFQ-05` | `R-01` | Kategori `MAKLON` tanpa `techPackUrl` | `R-01` | Ditolak |
| `UT-RFQ-06` | `R-02` | Jumlah rincian ukuran != `totalQuantity` | `R-02` | Ditolak |
| `UT-RFQ-07` | `R-02` | Ada rincian ukuran bernilai negatif | `R-02` | Ditolak |
| `UT-RFQ-08` | `R-03` | Tenggat penawaran `< 3` hari dari tanggal sekarang | `R-03` | Ditolak |
| `UT-RFQ-09` | `R-03` | Tenggat tanya jawab setelah tenggat penawaran | `R-03` | Ditolak |
| `UT-RFQ-10` | `R-03` | Target tanggal kirim `<=` tenggat penawaran | `R-03` | Ditolak |
| `UT-RFQ-11` | `R-04` | Cek `canEditRfqDirectly` per status | `R-04` | Hanya `DRAFT` yang boleh diubah langsung tanpa Addendum |
| `UT-RFQ-12` | `R-05` | Pembatalan tanpa alasan atau alasan `< 5` karakter | `R-05` | Ditolak |
| `UT-RFQ-13` | `R-05` | Pembatalan dengan alasan valid sebelum `AWARDED` | `R-05` | Diterima |
| `UT-RFQ-14` | `R-06` | Akses RFQ `TERBUKA` oleh UMKM mana pun | `R-06` | Diizinkan |
| `UT-RFQ-15` | `R-06` | Akses RFQ `UNDANGAN` oleh UMKM diundang vs tidak diundang | `R-06` | Hanya UMKM terdaftar di `invitations` yang diizinkan |
| `UT-RFQ-16` | State Machine | Transisi siklus normal (`DRAFT`→`OPEN`→`CLOSED`→`EVALUATING`→`SAMPLING`→`AWARDED`) | Spec 7.3.7 | Semua transisi sah diterima |
| `UT-RFQ-17` | State Machine | Transisi `OPEN` → `EXPIRED` (tanpa penawaran vs ada penawaran) | Spec 7.3.7 | Diterima jika tanpa penawaran; ditolak jika sudah ada penawaran |
| `UT-RFQ-18` | State Machine | Lompatan status ilegal (misal `DRAFT` → `AWARDED`) | Spec 7.3.7 | Ditolak |
| `UT-RFQ-19` | State Machine | Transisi keluar dari status terminal (`AWARDED`, `EXPIRED`, `CANCELLED`) | Spec 7.3.7 | Ditolak |
| `UT-LOT-01` | `splitIntoLots` | RFQ-0008: 200 kemeja dibagi 4 lot | `PBI-140` | Lot A & B: `5/18/18/7/2` (50), Lot C & D: `5/17/17/8/3` (50) |
| `UT-LOT-02` | `splitIntoLots` | Pembagian menjadi 2 lot | `PBI-140` | Total per ukuran dan total keseluruhan tetap terjaga |
| `UT-LOT-03` | `splitIntoLots` | Jumlah tidak habis dibagi | `PBI-140` | Tanpa bilangan pecahan, total tetap presisi |
| `UT-LOT-04` | `validateLotAllocation` | Konfigurasi RFQ-0008 valid | `R-08`..`R-12` | Lolos validasi |
| `UT-LOT-05` | `validateLotAllocation` | Jumlah lot di luar konfigurasi (1 atau 5 lot) | `R-08` | Ditolak |
| `UT-LOT-06` | `validateLotAllocation` | Lot melanggar qty minimum lot | `R-08` | Ditolak |
| `UT-LOT-07` | `validateLotAllocation` | `maks_lot_per_umkm` tidak valid | `R-11` | Ditolak |
| `UT-LOT-08` | `validateLotAllocation` | Mode `LOT` tanpa aturan konsistensi bahan / standar acuan | `R-10` | Ditolak |
| `UT-LOT-09` | `validateLotAllocation` | Qty masih bisa dipenuhi oleh 1 UMKM | `R-12` | Menampilkan saran/peringatan (bukan error) |
| `UT-SEC-05` | Ownership `F2` | `canViewIndustryRfq` oleh pemilik RFQ | Audit `F2` | Diizinkan (`true`) |
| `UT-SEC-06` | Ownership `F2` | `canViewIndustryRfq` oleh `ADMIN` | Audit `F2` | Diizinkan (`true`) |
| `UT-SEC-07` | Ownership `F2` | `canViewIndustryRfq` oleh organisasi industri lain | Audit `F2` | Ditolak (`false`) |
| `UT-SEC-08` | Ownership `F2` | `canViewIndustryRfq` bila org pemanggil kosong | Audit `F2` | Ditolak (`false`) |
| `UT-SEC-09` | Q&A `F3` | `answerQuestion` oleh organisasi industri bukan pemilik RFQ | Audit `F3` | Ditolak |
| `UT-SEC-10` | Q&A `F3` | `answerQuestion` untuk ID pertanyaan tidak ditemukan | Audit `F3` | Ditolak |
| `UT-SEC-11` | Q&A `F3` | `answerQuestion` oleh pemilik RFQ sah | Audit `F3` | Diizinkan dan jawaban tersimpan |

### 3.7 Rule-Based Matching (`PBI-143`, Spec 7.6)
**File:** `src/modules/matching/rules.test.ts` (12 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-MCH-01` | Tahap A (Filter) | Kandidat valid memenuhi seluruh 8 filter wajib | Spec 7.6 | Lulus penyaringan Tahap A |
| `UT-MCH-02` | Filter 1 | Akun UMKM bukan `VERIFIED` | `BR-01`, Spec 7.6 | Gugur di Filter 1 |
| `UT-MCH-03` | Filter 2 | Tidak memiliki kapabilitas kategori atau layanan | Spec 7.6 | Gugur di Filter 2 |
| `UT-MCH-04` | Filter 3 | Kapasitas bulanan `<` kebutuhan RFQ | Spec 7.6 | Gugur di Filter 3 |
| `UT-MCH-05` | Filter 4 | MOQ UMKM `>` qty RFQ | Spec 7.6 | Gugur di Filter 4 |
| `UT-MCH-06` | Filter 5 | Tidak menguasai dekorasi yang diminta | Spec 7.6 | Gugur di Filter 5 |
| `UT-MCH-07` | Filter 6 | Tidak menguasai bahan (kecuali bahan disediakan pembeli / CMT) | Spec 7.6 | Gugur bila Full Package, lulus bila CMT |
| `UT-MCH-08` | Filter 7 | Tidak memiliki sertifikasi wajib yang masih berlaku | Spec 7.6 | Gugur di Filter 7 |
| `UT-MCH-09` | Filter 8 | Area layanan tidak mencakup lokasi pengiriman | Spec 7.6 | Gugur di Filter 8 |
| `UT-MCH-10` | Tahap B (Skor) | UMKM tanpa riwayat transaksi | Spec 7.6 | Memakai nilai netral `5` untuk komponen reputasi |
| `UT-MCH-11` | Tahap B (Skor) | Ranking 4 kandidat contoh RFQ-0007 | Spec 7.6 | Skor mendekati `86, 82, 74, 68` dengan urutan & *tie-break* benar |
| `UT-MCH-12` | Mode LOT | Evaluasi kecocokan per lot pada mode `LOT` | Spec 7.6 | Mengembalikan `matchedLotNames` yang sesuai |

### 3.8 Penawaran / Quotations (`PBI-146`, `PBI-147`, `PBI-149`)
**File:** `src/modules/quotations/rules.test.ts` (6 test)

| ID | Grup | Skenario Test Case | Aturan / Spec | Hasil yang Diharapkan |
|---|---|---|---|---|
| `UT-QUO-01` | Kalkulasi Harga | Hitung total contoh CV Karya Mandiri Konveksi | Spec 7.4 | `118.000×200 + 96.000×100 + 350.000 + 200.000 = Rp33.750.000` (integer) |
| `UT-QUO-02` | Matriks Kesesuaian | Kesesuaian `7 dari 8` (`88%`) & tolak `TIDAK_SESUAI` pada syarat wajib | `Q-01`..`Q-03` | Skor `88%` benar; syarat wajib `TIDAK_SESUAI` ditolak |
| `UT-QUO-03` | Tenggat | Kirim penawaran setelah tenggat RFQ | `BR-12`, `Q-05` | Ditolak |
| `UT-QUO-04` | Peringatan | Lead time melewati target & komitmen kapasitas `> 100%` | `Q-06`, `Q-08` | Mengembalikan **peringatan**, bukan penolakan |
| `UT-QUO-05` | Mode LOT | UMKM menawar jumlah lot melebihi `maks_lot_per_umkm` | `PBI-149` | Ditolak |
| `UT-QUO-06` | Kerahasiaan | UMKM B mencoba membaca penawaran milik UMKM A | `BR-02`, `Q-04` | Ditolak (kerahasiaan antar-UMKM terjaga) |

### 3.9 Navigasi Shell & Utilitas Dasar
**File:** `src/config/navigation.test.ts` (5 test), `src/lib/utils.test.ts` (3 test), `src/lib/storage.test.ts` (2 test)

| ID | File | Skenario Test Case | Hasil yang Diharapkan |
|---|---|---|---|
| `UT-NAV-01`..`04` | `navigation.test.ts` | Navigasi untuk `INDUSTRY`, `UMKM`, `ADMIN`, dan fallback `PUBLIC` | Mengembalikan daftar menu yang tepat sesuai peran |
| `UT-NAV-05` | `navigation.test.ts` | Header tidak memuat tautan navigasi utama (aturan shell R1) | Verifikasi struktur navigasi terpusat di sidebar |
| `UT-UTL-01`..`03` | `utils.test.ts` | `cn()` merge/konflik kelas Tailwind & `formatRupiah()` integer | Kelas tergabung bersih; integer terformat `Rp...` |
| `UT-STR-01`..`02` | `storage.test.ts` | Validasi MIME type & batas ukuran file `> 5MB` pada `LocalStorageProvider` | MIME valid diterima; file `> 5MB` ditolak |

---

## 4. Katalog Lengkap End-to-End Test (`tests/e2e/*.spec.ts`)

Total: **13 file spec**, **63 test case** Playwright (Chromium).

### 4.1 E2E Fungsional (Alur Bisnis & Interaksi Database)

#### A. Autentikasi & RBAC — `tests/e2e/auth.spec.ts` (8 test)
| ID | Nama Test Case | Alur & Verifikasi Utama |
|---|---|---|
| `E2E-AUTH-01` | Alur Pendaftaran | Pilih peran, isi form registrasi, submit → diarahkan ke `/verifikasi-pending` |
| `E2E-AUTH-02` | Login Industri | Login `industri@nusantara.id` → redirect ke `/industri` |
| `E2E-AUTH-03` | Login Admin | Login `admin@rantainaik.id` → redirect ke `/admin` |
| `E2E-AUTH-04` | Login UMKM Verified | Login `umkm@karyamandiri.id` → redirect ke `/umkm` |
| `E2E-AUTH-05` | Akses Akun `PENDING` (`BR-01`) | Login `umkm.pending@sinar.id` → melihat banner peringatan verifikasi & guard `BR-01` |
| `E2E-AUTH-06` | RBAC Silang UMKM → Admin | UMKM mengakses `/admin` → ditolak dan dialihkan |
| `E2E-AUTH-07` | RBAC Silang Industri → UMKM | Industri mengakses `/umkm` → ditolak dan dialihkan kembali ke `/industri` |
| `E2E-AUTH-08` | Admin Verifikasi Akun | Admin login ke `/admin`, melihat tabel antrean, klik `Verifikasi (ACC)` → muncul pesan berhasil |

#### B. Profil, Dokumen & Verifikasi Admin — `tests/e2e/documents-verification.spec.ts` (4 test)
| ID | Nama Test Case | Alur & Verifikasi Utama |
|---|---|---|
| `E2E-DOC-01` | Edit Profil Organisasi | Ubah data profil organisasi, simpan → perubahan persisten saat dimuat ulang |
| `E2E-DOC-02` | Unggah Dokumen UMKM | UMKM mengunggah dokumen NIB → status tampil `"Menunggu Admin"` |
| `E2E-DOC-03` | Penolakan Dokumen oleh Admin | Admin buka modal `Panel Kurasi Admin (P23)`, klik Tolak, pilih alasan cepat, konfirmasi → muncul notifikasi perbaikan |
| `E2E-DOC-04` | Otorisasi Akses Berkas | Request langsung ke `/api/documents/[id]/file` oleh pengguna organisasi lain → ditolak (`401`/`403`) |

#### C. Master Data & Konfigurasi Platform — `tests/e2e/config.spec.ts` (5 test)
| ID | Nama Test Case | Alur & Verifikasi Utama |
|---|---|---|
| `E2E-CFG-01` | 6 Tab Konfigurasi P23.2 | Panel konfigurasi menampilkan 6 tab: Bobot Readiness, Bobot Matching, Parameter Platform, Aturan Rekomendasi, Kategori & Layanan, Uji & Sertifikasi |
| `E2E-CFG-02` | Validasi Real-time Total = 100 | Ubah bobot sehingga total != 100 → muncul error dan simpan ditolak |
| `E2E-CFG-03` | Simpan Bobot dengan Konfirmasi | Ubah bobot valid (total 100) → muncul modal konfirmasi → tersimpan ke DB |
| `E2E-CFG-04` | Parameter Platform dari DB | Menampilkan nilai bisnis komisi/lot/jendela waktu yang dimuat dari `platform_configs` |
| `E2E-CFG-05` | Taksonomi Tekstil | Tab Kategori & Layanan menampilkan hierarki kategori tekstil 2-tingkat |

#### D. Kapabilitas UMKM & Portofolio — `tests/e2e/capabilities.spec.ts` (5 test)
| ID | Nama Test Case | Alur & Verifikasi Utama |
|---|---|---|
| `E2E-CAP-01` | Layout Profil P4 & Kelengkapan | Menampilkan layout 2 kolom dan kartu persentase kelengkapan profil |
| `E2E-CAP-02` | Validasi MOQ > Kapasitas | Isi MOQ lebih besar dari kapasitas bulanan di slide-over → muncul pesan error validasi |
| `E2E-CAP-03` | Tambah Kapabilitas Produk | Submit kapabilitas valid → muncul pada tabel kapabilitas |
| `E2E-CAP-04` | Tambah Aset Mesin | Buka modal aset mesin, isi tipe/merek/jumlah → tersimpan dan tampil |
| `E2E-CAP-05` | Tambah Portofolio | Tambah item portofolio produk jadi → tampil di daftar portofolio |

#### E. Readiness Score & Gap Analysis — `tests/e2e/readiness.spec.ts` (5 test)
| ID | Nama Test Case | Alur & Verifikasi Utama |
|---|---|---|
| `E2E-RDY-01` | Navigasi dari Dashboard UMKM | Klik navigasi menuju `/umkm/readiness` |
| `E2E-RDY-02` | Ringkasan Skor & 4 Tier | Menampilkan skor, label tier, dan bilah tersegmen 4 tier |
| `E2E-RDY-03` | Accordion Komponen A–F | Membuka rincian 6 komponen skor (Legalitas s.d. Finansial) |
| `E2E-RDY-04` | Modal Formula Transparan | Klik `"Cara skor dihitung"` → dialog formula terbuka |
| `E2E-RDY-05` | Hitung Ulang Skor | Klik `"Hitung Ulang Skor"` → memicu pembaruan `ReadinessSnapshot` |

#### F. RFQ Item Tunggal, Wizard, Q&A & Addendum — `tests/e2e/rfq.spec.ts` (5 test)
| ID | Nama Test Case | Alur & Verifikasi Utama |
|---|---|---|
| `E2E-RFQ-01` | Dashboard RFQ Industri (P12) | Verifikasi header portal industri, tab Aktif/Draft, dan tombol `Buat RFQ Baru` |
| `E2E-RFQ-02` | Wizard 10 Langkah & Simpan Draft (P13) | Buka `/industri/rfq/baru`, lanjut ke Langkah 3, cek auto-sum `200 pcs`, klik `Simpan Draft` → berhasil |
| `E2E-RFQ-03` | Detail RFQ-0007 Sisi UMKM (P7) | Buka `/umkm/rfq/RFQ-0007`, verifikasi total `300 pcs (2 item)`, rincian ukuran, dan rekam jejak pembeli |
| `E2E-RFQ-04` | Tanya Jawab Anonim (`Q-04`) | Buka tab Tanya Jawab, kirim pertanyaan baru sebagai UMKM → tersimpan secara anonim |
| `E2E-RFQ-05` | Tab Addendum Resmi (`R-04`) | Buka tab Addendum Resmi pada detail RFQ → riwayat addendum tampil |

---

### 4.2 E2E Visual, Layout Shell, Responsivitas & Navigasi

#### G. Homepage Publik R3 — `tests/e2e/r3-public-homepage.spec.ts` (11 test)
| ID | Nama Test Case | Verifikasi Utama |
|---|---|---|
| `E2E-R3-01`..`06` | Responsif di 6 Breakpoint (`360`, `390`, `768`, `1024`, `1280`, `1440px`) | Bebas *horizontal scroll*, tidak ada `<aside>` sidebar, screenshot tersimpan |
| `E2E-R3-07` | Mobile Sheet (`<1024px`) | Buka drawer lewat hamburger, kunci body scroll, tutup lewat tombol `X` & tombol `Esc` |
| `E2E-R3-08` | Keyboard Dropdown Desktop | Navigasi dropdown navbar dengan `Enter`, `ArrowDown`, dan `Esc` |
| `E2E-R3-09` | Audit Desain & Kontras | 0 elemen `rounded-full` struktural & verifikasi kontras pita gelap WCAG |
| `E2E-R3-10` | Integritas Konten | Data contoh berlabel `"Data contoh"` & escrow berstatus `"Dalam pengembangan"` |
| `E2E-R3-11` | Konsistensi Halaman Auth | `/login` & `/register` konsisten menggunakan `PublicLayout` tanpa sidebar |

#### H. Redesign Portal Industri R2 — `tests/e2e/industri-redesign.spec.ts` (8 test)
| ID | Nama Test Case | Rute Diuji |
|---|---|---|
| `E2E-IND-01` | Dashboard Pengadaan: `PageHeader`, `SearchBar`, 0 pil (`1280px` & `390px`) | `/industri` |
| `E2E-IND-02` | Katalog RFQ Saya: grouping status, `SearchBar`, padding `px-6 py-5` | `/industri/rfq` |
| `E2E-IND-03` | Detail RFQ Industri: banner pratinjau UMKM, kontrol addendum, tab komparasi | `/industri/rfq/[id]` |
| `E2E-IND-04` | Evaluasi Penawaran Masuk: metrik komparasi, status tabs, negosiasi `BR-03` *(UI baseline)* | `/industri/penawaran` |
| `E2E-IND-05` | Cari UMKM (Scouting Direktori): kompartemen search & filter menyatu | `/industri/mitra` |
| `E2E-IND-06` | Order & Escrow: pelacakan milestone 2-tahap & pendanaan 100% *(UI baseline)* | `/industri/order` |
| `E2E-IND-07` | Profil & Legalitas: kompartemen 1px 2-kolom menyatu | `/industri/profil` |
| `E2E-IND-08` | Sidebar Navigation Industri: tepat hanya 1 item aktif per halaman | Seluruh rute Industri |

#### I. Redesign Portal UMKM R2 & Navigasi — `tests/e2e/umkm-redesign.spec.ts` (4 test) & `tests/e2e/umkm-navigation-features.spec.ts` (3 test)
| ID | Nama Test Case | Rute Diuji |
|---|---|---|
| `E2E-UMK-01` | Dashboard UMKM: `PageHeader`, `SearchBar`, feed kompartemen tanpa pil | `/umkm` |
| `E2E-UMK-02` | Profil UMKM: 2-kolom kompartemen, avatar kotak, modal tanpa pil | `/umkm/profil` |
| `E2E-UMK-03` | Readiness Score: bilah 4-tier bergaris, 3 langkah naik tier, accordion | `/umkm/readiness` |
| `E2E-UMK-04` | Detail RFQ: tab underline, `StatusBadge`, grid spesifikasi tanpa pil | `/umkm/rfq/[id]` |
| `E2E-UMK-05` | Sidebar Navigation UMKM: tepat hanya 1 item aktif per halaman | Seluruh rute UMKM |
| `E2E-UMK-06` | Halaman Pencarian RFQ: in-page search bar, filter panel, interaksi pencarian | `/umkm/rfq` |
| `E2E-UMK-07` | Halaman Penawaran Saya: metrik 4-kolom, tab status, list penawaran *(UI baseline)* | `/umkm/penawaran` |

#### J. Redesign Portal Admin R2 — `tests/e2e/admin-redesign.spec.ts` (5 test)
| ID | Nama Test Case | Rute Diuji |
|---|---|---|
| `E2E-ADM-01` | Dashboard Admin: `PageHeader`, `SearchBar`, 4-stat strip, 0 pil | `/admin` |
| `E2E-ADM-02` | Verifikasi Akun & Dokumen Terpadu: single page, tabs, `SearchBar` | `/admin/verifikasi` |
| `E2E-ADM-03` | Mediasi Sengketa QC: arbitrase, stat strip, modal keputusan *(UI baseline)* | `/admin/sengketa` |
| `E2E-ADM-04` | Ledger Escrow & Rekonsiliasi: invarian, angka monospace *(UI baseline)* | `/admin/ledger` |
| `E2E-ADM-05` | Konfigurasi Master Data: 6 underline tabs & validasi bobot | `/admin/konfigurasi` |

#### K. Spec Desain R1 & Shell Awal — `tests/e2e/design-system.spec.ts` (4 test) & `tests/e2e/shell.spec.ts` (1 test)
| ID | Nama Test Case | Status Sinkronisasi |
|---|---|---|
| `E2E-DS-01` | Halaman Beranda R1 (`design-system.spec.ts`) | **Perlu pembaruan** (lihat Bagian 6) |
| `E2E-DS-02` | Halaman Login Desktop `1280px` (kontras WCAG `>= 4.5:1`, border input `>= 3:1`, radius `4px`) | Aktif |
| `E2E-DS-03` | Halaman Login Mobile `390px` (bebas horizontal scroll) | Aktif |
| `E2E-DS-04` | Halaman Industri di dalam shell (`sidebar 256px`, `sticky top-0`, mobile drawer) | Aktif |
| `E2E-SHL-01` | Halaman Utama Shell (`shell.spec.ts`) | **Perlu pembaruan** (lihat Bagian 6) |

---

## 5. Lokasi Bukti & Artefak Hasil Pengujian

| Jenis Bukti | Lokasi | Cara Mengakses / Menghasilkan |
|---|---|---|
| **Laporan HTML Playwright** | `playwright-report/index.html` | `pnpm exec playwright test --reporter=html` lalu `pnpm exec playwright show-report` |
| **Trace & Screenshot Kegagalan** | `test-results/` | Otomatis tercipta saat ada kegagalan / *retry* di Playwright |
| **Screenshot Visual E2E** | Direktori artefak yang dikonfigurasi di `*-redesign.spec.ts` & `design-system.spec.ts` | Otomatis tersimpan saat menjalankan spec redesign (`1280px` & `390px`) |
| **Output Unit Test Vitest** | Terminal / stdout (atau `coverage/` jika pakai `--coverage`) | `pnpm vitest run --fileParallelism=false` |
| **Bukti CI Otomatis** | GitHub Actions tab pada repositori (`CI / Lint, Typecheck, Test, and Build`) | Berjalan otomatis di setiap `push` / `pull_request` ke `main` & `develop` |

---

## 6. Celah Cakupan (*Coverage Gaps*) & Catatan Penting

1. **2 Spec E2E Halaman Utama Usang Pasca-Merge Homepage R3 (PR #11):**
   - `tests/e2e/shell.spec.ts` dan test 1 di `tests/e2e/design-system.spec.ts` masih mencari teks `"PLATFORM BROKER PENGADAAN TEKSTIL B2B"` serta tab `"Semua Tender Terbuka"`.
   - Pada Homepage R3 terbaru (`src/components/landing/Hero.tsx`), teksnya berubah menjadi `"PLATFORM PENGADAAN TEKSTIL B2B"`. Gunakan `tests/e2e/r3-public-homepage.spec.ts` sebagai acuan utama homepage, atau perbarui kedua spec lama tersebut.
2. **Hardcoded Path Screenshot Lintas OS (`r3-public-homepage.spec.ts`):**
   - Di `tests/e2e/r3-public-homepage.spec.ts` baris 36–38 terdapat path Windows hardcoded (`C:/Users/rahma/...`). Di macOS, path tersebut akan membuat folder literal bernama `C:` di root proyek kecuali diubah menjadi path relatif seperti `test-results/screenshots/r3`.
3. **Fitur Pull Terbaru (PBI-137 s.d. PBI-139) Belum Memiliki E2E Test:**
   - Alokasi Lot di Langkah 4 Wizard RFQ (`RfqWizardClient.tsx`), engine *Matching*, dan aturan *Quotations* sudah memiliki **27 unit test**, tetapi belum memiliki file spec Playwright di `tests/e2e/`.
4. **Halaman UI Baseline Belum Menguji Transaksi DB:**
   - `/industri/penawaran`, `/industri/order`, `/umkm/penawaran`, `/admin/sengketa`, dan `/admin/ledger` saat ini masih berbasis data simulasi UI, sehingga E2E-nya baru memvalidasi tampilan, navigasi, dan responsivitas.
5. **Kestabilan Memori Vitest:**
   - Pada perangkat dengan batas RAM ketat, jalankan `pnpm vitest run --fileParallelism=false` untuk menghindari *Out of Memory* saat memuat banyak environment `jsdom` sekaligus.
