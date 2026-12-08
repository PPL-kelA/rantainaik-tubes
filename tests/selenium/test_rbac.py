"""
Pengujian fungsional RBAC (Role-Based Access Control) RantaiNaik dengan
Selenium + pytest. Fitur: pembatasan akses rute berdasarkan peran, dijalankan
oleh src/middleware.ts.

Seluruh kasus sifatnya read-only: tidak ada data yang ditulis.

Tabel kasus uji
-----------------------------------------------------------------------------
RB-01 | Tamu (belum login) membuka /umkm
      | Pre : tidak ada sesi
      | Data: GET /umkm
      | Exp : diarahkan ke /login dengan callbackUrl=/umkm

RB-02 | Tamu membuka /admin
      | Pre : tidak ada sesi
      | Data: GET /admin
      | Exp : diarahkan ke /login dengan callbackUrl=/admin

RB-03 | Pengguna yang sudah login membuka /login
      | Pre : login sebagai UMKM
      | Data: GET /login
      | Exp : diarahkan ke dashboard /umkm (tidak melihat form login lagi)

RB-04 | INDUSTRY mencoba membuka area UMKM
      | Pre : login sebagai industri@nusantara.id
      | Data: GET /umkm
      | Exp : ditolak, diarahkan ke /industri?error=unauthorized

RB-05 | UMKM mencoba membuka area ADMIN
      | Pre : login sebagai umkm@karyamandiri.id
      | Data: GET /admin
      | Exp : ditolak, diarahkan ke /umkm?error=unauthorized
-----------------------------------------------------------------------------
Menjalankan:
  BASE_URL=https://rantainaik-tubes-v2.vercel.app SELENIUM_BROWSER=firefox \
  pytest tests/selenium/test_rbac.py -v
"""

import pytest
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from helpers import AKUN_UMKM, AKUN_INDUSTRI, BASE_URL, WAIT, login_sampai_dashboard


def test_r01_tamu_ke_area_umkm_diarahkan_ke_login(driver):
    """RB-01: tamu -> /umkm -> /login?callbackUrl=/umkm."""
    driver.get(f"{BASE_URL}/umkm")

    WebDriverWait(driver, WAIT).until(EC.url_contains("/login"))
    assert "callbackUrl=%2Fumkm" in driver.current_url, driver.current_url


def test_r02_tamu_ke_area_admin_diarahkan_ke_login(driver):
    """RB-02: tamu -> /admin -> /login?callbackUrl=/admin."""
    driver.get(f"{BASE_URL}/admin")

    WebDriverWait(driver, WAIT).until(EC.url_contains("/login"))
    assert "callbackUrl=%2Fadmin" in driver.current_url, driver.current_url


def test_r03_umkm_yang_sudah_login_tak_bisa_lihat_form_login(driver):
    """RB-03: UMKM login -> buka /login -> diarahkan ke /umkm."""
    login_sampai_dashboard(driver, *AKUN_UMKM)

    driver.get(f"{BASE_URL}/login")
    WebDriverWait(driver, WAIT).until(EC.url_contains("/umkm"))
    assert "/umkm" in driver.current_url, driver.current_url


def test_r04_industri_ditolak_di_area_umkm(driver):
    """RB-04: INDUSTRY -> /umkm -> /industri?error=unauthorized."""
    login_sampai_dashboard(driver, *AKUN_INDUSTRI)

    driver.get(f"{BASE_URL}/umkm")
    WebDriverWait(driver, WAIT).until(EC.url_contains("/industri"))
    assert "error=unauthorized" in driver.current_url, driver.current_url


def test_r05_umkm_ditolak_di_area_admin(driver):
    """RB-05: UMKM -> /admin -> /umkm?error=unauthorized."""
    login_sampai_dashboard(driver, *AKUN_UMKM)

    driver.get(f"{BASE_URL}/admin")
    WebDriverWait(driver, WAIT).until(EC.url_contains("/umkm"))
    assert "error=unauthorized" in driver.current_url, driver.current_url