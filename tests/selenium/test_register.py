"""
Pengujian fungsional fitur Registrasi RantaiNaik dengan Selenium + pytest.
Fitur: pendaftaran akun dua langkah (pilih peran -> data akun & usaha) di
src/app/(public)/register/page.tsx, validasi oleh RegisterSchema (zod) lewat
registerAction.

SEMUA kasus di sini sengaja ditolak validasi, jadi tidak ada akun yang
tertulis ke database (aman untuk lingkungan produksi bersama).

Tabel kasus uji
-----------------------------------------------------------------------------
RG-01 | Transisi langkah 1 -> langkah 2
      | Pre : halaman /register terbuka
      | Data: klik "Lanjutkan Pendaftaran" (peran tidak diubah)
      | Exp : langkah 2 terbuka (peran berdefault UMKM, tidak ada gerbang
      |       validasi di transisi ini)

RG-02 | Kata sandi 7 karakter (BVA batas bawah dikurangi 1)
      | Pre : form langkah 2 terbuka, field lain valid
      | Data: password "Pass123" (7 karakter, huruf+angka)
      | Exp : ditolak, tetap di /register (pesan generik; pesan spesifik
      |       per field TIDAK tampil -> temuan T-03, lihat bawah)

RG-03 | Kata sandi 8 karakter tanpa angka
      | Pre : form langkah 2 terbuka, field lain valid
      | Data: password "Password" (8 huruf)
      | Exp : ditolak, tetap di /register (pesan generik -> temuan T-03)

RG-04 | Nomor telepon 8 digit (BVA batas bawah dikurangi 1)
      | Pre : form langkah 2 terbuka, field lain valid
      | Data: picPhone "08123456", kata sandi valid
      | Exp : ditolak, tetap di /register (pesan generik -> temuan T-03)

RG-05 | Seluruh field valid (_expected result_ mengikuti BR-01)
      | Pre : form langkah 2 terbuka
      | Data: seluruh field valid, email selenium.rg05@test.local
      | Exp : diarahkan ke /verifikasi-pending (akun baru PENDING menunggu
      |       verifikasi admin)
      | Catatan: ditandai xfail. Baca kode: form tidak mengirim agreeTerms
      | yang diwajibkan RegisterSchema, sehingga parse zod selalu gagal dan
      | pendaftaran selalu ditolak. Kalau kasus ini XPASS, berarti kode yang
      | ter-deploy berbeda dan pendaftaran benar-benar jalan.
-----------------------------------------------------------------------------
Menjalankan:
  BASE_URL=https://rantainaik-tubes-v2.vercel.app SELENIUM_BROWSER=firefox \
  pytest tests/selenium/test_register.py -v
"""

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from helpers import BASE_URL, WAIT, tunggu_hidrasi

REGISTER_URL = f"{BASE_URL}/register"
TUNGGU_SUBMIT = 20  # server action di Vercel kadang perlu waktu lebih lama

KARTU_UMKM = (By.XPATH, "//h3[contains(., 'Saya UMKM Konveksi')]")
TOMBOL_LANJUT = (By.XPATH, "//button[contains(., 'Lanjutkan Pendaftaran')]")
JUDUL_LANGKAH2 = (By.XPATH, "//h1[contains(., 'Langkah 2')]")
TOMBOL_DAFTAR = (By.XPATH, "//button[contains(., 'Daftarkan Akun Sekarang')]")

FIELD_PIC = (By.CSS_SELECTOR, 'input[placeholder="Nama lengkap penanggung jawab"]')
FIELD_EMAIL = (By.CSS_SELECTOR, 'input[placeholder="email@usaha.com"]')
FIELD_TELEPON = (By.CSS_SELECTOR, 'input[placeholder="08123456789"]')
FIELD_SANDI = (By.CSS_SELECTOR, 'input[placeholder="Minimal 8 karakter"]')
FIELD_KONFIRMASI = (By.CSS_SELECTOR, 'input[placeholder="Ulangi kata sandi"]')
FIELD_USAHA = (By.CSS_SELECTOR, 'input[placeholder="Contoh: CV Berkah Busana Makmur"]')


def buka_form_langkah2(driver):
    """Buka /register dan pindah ke langkah 2 dengan peran UMKM (default)."""
    driver.get(REGISTER_URL)
    WebDriverWait(driver, WAIT).until(
        EC.element_to_be_clickable(KARTU_UMKM)
    )
    tunggu_hidrasi(driver)
    driver.find_element(*TOMBOL_LANJUT).click()
    WebDriverWait(driver, WAIT).until(
        EC.visibility_of_element_located(JUDUL_LANGKAH2)
    )
    tunggu_hidrasi(driver)


def isi_form(driver, email, telepon, sandi):
    """Mengisi seluruh field wajib; field lain memakai nilai default halaman."""
    driver.find_element(*FIELD_PIC).send_keys("Tester Selenium")
    driver.find_element(*FIELD_EMAIL).send_keys(email)
    driver.find_element(*FIELD_TELEPON).send_keys(telepon)
    driver.find_element(*FIELD_SANDI).send_keys(sandi)
    driver.find_element(*FIELD_KONFIRMASI).send_keys(sandi)
    driver.find_element(*FIELD_USAHA).send_keys("Konveksi Uji Otomatis")
    # Kota dan Provinsi sudah terisi nilai default (Bandung / Jawa Barat).


PESAN_GENERIK = "Terjadi kesalahan saat pendaftaran. Silakan coba lagi."


def klik_daftar(driver):
    driver.find_element(*TOMBOL_DAFTAR).click()


def ambil_pesan_gagal(driver):
    """
    Mengambil pesan error kotak merah setelah submit.
    Perilaku teramati di deployment (10 Nov 2026): pesan yang tampil selalu
    generik, bukan pesan spesifik per field, karena registerAction membaca
    ZodError.errors yang sudah tidak ada di zod v4 (yang benar .issues).
    Dicatat sebagai temuan T-03; kalau tim memperbaikinya, tiga tes di bawah
    akan gagal dan memang begitu tanda bahwa suite perlu diupdate.
    """
    return WebDriverWait(driver, TUNGGU_SUBMIT).until(
        EC.visibility_of_element_located(
            (By.XPATH, "//span[contains(., 'Terjadi kesalahan saat pendaftaran')]")
        )
    ).text.strip()


def test_rg01_transisi_ke_langkah_2(driver):
    """RG-01: langkah 1 -> langkah 2 terbuka tanpa gerbang validasi."""
    buka_form_langkah2(driver)

    # Bukti tambahan: field email langkah 2 benar-benar tampil.
    email_el = driver.find_element(*FIELD_EMAIL)
    assert email_el.is_displayed(), "Field email langkah 2 tidak tampil"


def test_rg02_kata_sandi_kurang_dari_8_karakter(driver):
    """RG-02: sandi 7 karakter ditolak (pesan generik; pesan spesifik = temuan T-03)."""
    buka_form_langkah2(driver)
    isi_form(driver, "selenium.rg02@test.local", "08123456789", "Pass123")
    klik_daftar(driver)

    pesan = ambil_pesan_gagal(driver)
    assert PESAN_GENERIK in pesan
    assert "/register" in driver.current_url, driver.current_url


def test_rg03_kata_sandi_tanpa_angka(driver):
    """RG-03: sandi tanpa angka ditolak (pesan generik; spesifik = temuan T-03)."""
    buka_form_langkah2(driver)
    isi_form(driver, "selenium.rg03@test.local", "08123456789", "Password")
    klik_daftar(driver)

    pesan = ambil_pesan_gagal(driver)
    assert PESAN_GENERIK in pesan
    assert "/register" in driver.current_url, driver.current_url


def test_rg04_nomor_telepon_kurang_dari_9_digit(driver):
    """RG-04: telepon 8 digit ditolak (pesan generik; spesifik = temuan T-03)."""
    buka_form_langkah2(driver)
    isi_form(driver, "selenium.rg04@test.local", "08123456", "Password123")
    klik_daftar(driver)

    pesan = ambil_pesan_gagal(driver)
    assert PESAN_GENERIK in pesan
    assert "/register" in driver.current_url, driver.current_url


@pytest.mark.xfail(
    reason=(
        "Temuan: registerAction mewajibkan agreeTerms (RegisterSchema), tetapi "
        "form tidak memiliki checkbox tersebut dan tidak mengirim nilainya, "
        "sehingga parse zod selalu gagal dan pendaftaran selalu ditolak. "
        "XPASS berarti kode ter-deploy sudah berbeda."
    ),
    strict=False,
)
def test_rg05_pendaftaran_data_valid(driver):
    """RG-05: seluruh field valid -> /verifikasi-pending (BR-01: PENDING)."""
    buka_form_langkah2(driver)
    isi_form(driver, "selenium.rg05@test.local", "08123456789", "Password123")
    klik_daftar(driver)

    WebDriverWait(driver, TUNGGU_SUBMIT).until(
        EC.url_contains("/verifikasi-pending")
    )
    assert "/verifikasi-pending" in driver.current_url, driver.current_url

# TEMUAN T-03 (verifikasi empiris 10 Nov 2026, tangkapan layar di artifacts/)
# Semua penolakan registrasi menampilkan pesan generik "Terjadi kesalahan saat
# pendaftaran. Silakan coba lagi." padahal RegisterSchema punya pesan spesifik
# per field. Penyebab di kode: registerAction (src/modules/auth/actions.ts)
# mengambil pesan lewat `error.errors`, padahal ZodError zod v4 memakai
# `error.issues`. Dampak: pengguna tidak tahu field mana yang salah.
# Perbaikan yang disarankan: ganti menjadi `error.issues?.[0]?.message`.
# 