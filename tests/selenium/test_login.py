"""
Pengujian fungsional fitur Login RantaiNaik dengan Selenium + pytest.
Sasaran default: http://localhost:3000; untuk deployment produksi:

  BASE_URL=https://rantainaik-tubes-v2.vercel.app pytest tests/selenium/test_login.py -v

Tabel kasus uji (Lembar Kerja 5.1)
-----------------------------------------------------------------------------
TC-01 | Login valid akun UMKM
      | Pre : aplikasi jalan, DB sudah di-seed (pnpm prisma db seed)
      | Data: umkm@karyamandiri.id / Password123
      | Exp : masuk ke /umkm

TC-02 | Login dengan kata sandi salah (kelas invalid: kredensial tidak cocok)
      | Pre : akun uji ada
      | Data: umkm.pending@sinar.id / PasswordSalah123
      | Exp : pesan "Email atau kata sandi tidak cocok, atau akun sedang
      |       terkunci." tampil, tetap di /login

TC-03 | Login dengan email belum terdaftar (kelas invalid: akun tidak ada)
      | Pre : akun uji ada
      | Data: tidak.terdaftar@rantainaik.id / Password123
      | Exp : pesan yang sama tampil, tetap di /login

TC-04 | Email kosong (kelas invalid: field wajib kosong)
      | Pre : halaman login terbuka
      | Data: (kosong) / Password123
      | Exp : form tidak dikirim (validasi native HTML5 menahan), tetap di
      |       /login, tidak ada pesan error dari aplikasi

TC-05 | Login valid akun INDUSTRY
      | Pre : aplikasi jalan, DB sudah di-seed
      | Data: industri@nusantara.id / Password123
      | Exp : masuk ke /industri
-----------------------------------------------------------------------------
Catatan TC-02: setiap kegagalan menambah failed_login_attempts akun uji.
Batas MAX_FAILED_LOGIN_ATTEMPTS = 5, lalu akun terkunci 15 menit
(lihat src/modules/auth/rules.ts). Karena itu TC-02 memakai akun demo
"pending" yang paling tidak kritis. Untuk mereset setelah beberapa kali
percobaan:

  pnpm prisma db execute --stdin <<< \
  "UPDATE users SET failed_login_attempts = 0, locked_until = NULL \
   WHERE email = 'umkm.pending@sinar.id';"

Menjalankan (browser chrome or firefox, default headless):
  source .venv/bin/activate
  BASE_URL=https://rantainaik-tubes-v2.vercel.app \
  SELENIUM_BROWSER=firefox pytest tests/selenium/test_login.py -v
  # satu kasus saja:
  pytest tests/selenium/test_login.py -v -k tc02

Variabel lingkungan: BASE_URL, SELENIUM_BROWSER (chrome|firefox),
HEADLESS=0 untuk melihat browser, CHROME_BIN untuk Chrome non-standar.
"""

import os

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait
from selenium.common.exceptions import TimeoutException

BASE_URL = os.getenv("BASE_URL", "http://localhost:3000")
LOGIN_URL = f"{BASE_URL}/login"
WAIT = 15

# Halaman login tidak punya atribut id/name/data-testid (lihat
# src/app/(public)/login/page.tsx), jadi selektor memakai type elemen.
EMAIL = (By.CSS_SELECTOR, 'input[type="email"]')
PASSWORD = (By.CSS_SELECTOR, 'input[type="password"]')
SUBMIT = (By.CSS_SELECTOR, 'button[type="submit"]')
ERROR_BOX = (By.XPATH, "//span[contains(., 'tidak cocok')]")

PESAN_GAGAL = "Email atau kata sandi tidak cocok, atau akun sedang terkunci."

AKUN_UMKM = ("umkm@karyamandiri.id", "Password123")
AKUN_INDUSTRI = ("industri@nusantara.id", "Password123")
AKUN_PENDING = "umkm.pending@sinar.id"


def tunggu_hidrasi(d, timeout=5):
    """
    Menunggu React selesai hidrasi sebelum tombol submit diklik. Tanpa ini,
    klik yang terlalu cepat hanya memicu submit form native (URL berubah
    menjadi /login?email=...) sehingga hasil uji menyesatkan.
    React menempelkan properti internal __reactProps$... pada elemen DOM
    setelah komponen ter-hidrasi, jadi itu dipakai sebagai penanda.
    """
    script = (
        "const b = document.querySelector('button[type=\"submit\"]');"
        "return !!b && Object.keys(b).some(k => k.startsWith('__reactProps$'));"
    )
    try:
        WebDriverWait(d, timeout).until(lambda drv: drv.execute_script(script))
    except TimeoutException:
        # Penanda internal bisa berubah antar versi React. Klik tetap dicoba;
        # assertion sesudahnya yang menentukan lulus atau gagal.
        pass


def buka_login(driver):
    driver.get(LOGIN_URL)
    WebDriverWait(driver, WAIT).until(EC.visibility_of_element_located(EMAIL))
    tunggu_hidrasi(driver)


def isi_form(driver, email, password):
    email_el = WebDriverWait(driver, WAIT).until(
        EC.element_to_be_clickable(EMAIL)
    )
    email_el.clear()
    if email:
        email_el.send_keys(email)

    password_el = driver.find_element(*PASSWORD)
    password_el.clear()
    if password:
        password_el.send_keys(password)


def klik_masuk(driver):
    driver.find_element(*SUBMIT).click()


def ambil_pesan_error(driver):
    return WebDriverWait(driver, WAIT).until(
        EC.visibility_of_element_located(ERROR_BOX)
    ).text.strip()


def masih_di_login(driver):
    return driver.current_url.split("?")[0].rstrip("/") == LOGIN_URL.rstrip("/")


def test_tc01_login_valid_umkm(driver):
    """TC-01: kredensial valid akun UMKM -> dashboard UMKM."""
    buka_login(driver)
    isi_form(driver, *AKUN_UMKM)
    klik_masuk(driver)

    WebDriverWait(driver, WAIT).until(EC.url_contains("/umkm"))
    assert "/umkm" in driver.current_url


def test_tc02_password_salah(driver):
    """TC-02: kata sandi salah -> pesan kesalahan, tetap di halaman login."""
    buka_login(driver)
    isi_form(driver, AKUN_PENDING, "PasswordSalah123")
    klik_masuk(driver)

    pesan = ambil_pesan_error(driver)
    assert pesan == PESAN_GAGAL
    assert masih_di_login(driver), f"URL tak terduga: {driver.current_url}"


def test_tc03_email_tidak_terdaftar(driver):
    """TC-03: email belum terdaftar -> pesan kesalahan, tetap di /login."""
    buka_login(driver)
    isi_form(driver, "tidak.terdaftar@rantainaik.id", "Password123")
    klik_masuk(driver)

    pesan = ambil_pesan_error(driver)
    assert pesan == PESAN_GAGAL
    assert masih_di_login(driver), f"URL tak terduga: {driver.current_url}"


def test_tc04_email_kosong(driver):
    """TC-04: email kosong -> validasi native menahan submit, tidak ada request."""
    buka_login(driver)
    isi_form(driver, "", "Password123")
    klik_masuk(driver)

    email_el = driver.find_element(*EMAIL)
    nilai = driver.execute_script(
        "return {kosong: arguments[0].validity.valueMissing, "
        "valid: arguments[0].validity.valid};",
        email_el,
    )
    assert nilai["kosong"] is True, "Validasi required tidak aktif pada field email"
    assert nilai["valid"] is False
    assert masih_di_login(driver), f"URL tak terduga: {driver.current_url}"

    # Tidak boleh ada pesan error dari aplikasi: form memang tidak dikirim.
    with pytest.raises(TimeoutException):
        WebDriverWait(driver, 3).until(EC.visibility_of_element_located(ERROR_BOX))


def test_tc05_login_valid_industri(driver):
    """TC-05: kredensial valid akun INDUSTRY -> dashboard industri."""
    buka_login(driver)
    isi_form(driver, *AKUN_INDUSTRI)
    klik_masuk(driver)

    WebDriverWait(driver, WAIT).until(EC.url_contains("/industri"))
    assert "/industri" in driver.current_url
