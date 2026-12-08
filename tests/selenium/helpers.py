"""
Fungsi bantu bersama untuk suite Selenium RantaiNaik.

Dipakai oleh test_rbac.py dan test_register.py. test_login.py berdiri sendiri
(sesuai modul praktikum) meskipun logikanya mirip.
"""

import os

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait
from selenium.common.exceptions import TimeoutException

BASE_URL = os.getenv("BASE_URL", "http://localhost:3000")
LOGIN_URL = f"{BASE_URL}/login"
WAIT = 15

EMAIL_FIELD = (By.CSS_SELECTOR, 'input[type="email"]')
PWD_FIELD = (By.CSS_SELECTOR, 'input[type="password"]')
TOMBOL_MASUK = (By.CSS_SELECTOR, 'button[type="submit"]')

DASHBOARD_PER_ROLE = {"UMKM": "/umkm", "INDUSTRY": "/industri", "ADMIN": "/admin"}
DASHBOARD_PART = ("/umkm", "/admin", "/industri")

# Akun uji bawaan seed (prisma/seed.ts), kata sandi seragam Password123.
AKUN_UMKM = ("umkm@karyamandiri.id", "Password123")
AKUN_INDUSTRI = ("industri@nusantara.id", "Password123")
AKUN_ADMIN = ("admin@rantainaik.id", "Password123")


def tunggu_hidrasi(d, timeout=5):
    """
    Menunggu React selesai hidrasi sebelum tombol diklik. Tanpa ini, klik yang
    terlalu cepat tidak memicu handler React sehingga hasil uji menyesatkan.
    React menempelkan properti internal __reactProps$... pada elemen DOM setelah
    komponen ter-hidrasi, jadi itu dipakai sebagai penanda. Dipakai untuk tombol
    mana pun (bukan hanya button[type=submit], karena wizard langkah 1 tidak
    memiliki submit button).
    """
    script = (
        "const b = document.querySelector('button');"
        "return !!b && Object.keys(b).some(k => k.startsWith('__reactProps$'));"
    )
    try:
        WebDriverWait(d, timeout).until(lambda drv: drv.execute_script(script))
    except TimeoutException:
        # Penanda internal bisa berubah antar versi React. Klik tetap dicoba;
        # assertion sesudahnya yang menentukan lulus atau gagal.
        pass


def buka_login(d):
    d.get(LOGIN_URL)
    WebDriverWait(d, WAIT).until(EC.visibility_of_element_located(EMAIL_FIELD))
    tunggu_hidrasi(d)


def isi_kredensial(d, email, password):
    email_el = WebDriverWait(d, WAIT).until(EC.element_to_be_clickable(EMAIL_FIELD))
    email_el.clear()
    email_el.send_keys(email)

    pwd_el = d.find_element(*PWD_FIELD)
    pwd_el.clear()
    pwd_el.send_keys(password)


def klik_masuk(d):
    d.find_element(*TOMBOL_MASUK).click()


def login_sampai_dashboard(d, email, password, timeout=WAIT):
    """
    Login dan tunggu sampai mendarat di dashboard sesuai role.
    Mengembalikan URL akhir.
    """
    buka_login(d)
    isi_kredensial(d, email, password)
    klik_masuk(d)

    WebDriverWait(d, timeout).until(
        lambda drv: any(part in drv.current_url for part in DASHBOARD_PART)
    )
    return d.current_url


def ambil_pesan_error(d, potongan="tidak cocok", timeout=WAIT):
    """Mengambil teks pesan error merah yang berisi `potongan` tertentu."""
    el = WebDriverWait(d, timeout).until(
        EC.visibility_of_element_located(
            (By.XPATH, f"//span[contains(., '{potongan}')]")
        )
    )
    return el.text.strip()