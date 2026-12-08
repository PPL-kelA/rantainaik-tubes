"""
Fixture Selenium untuk pengujian fungsional fitur Login RantaiNaik.

Tidak memakai time.sleep: semua penantian memakai WebDriverWait terhadap
kondisi tertentu, sesuai rubrik modul ("tanpa time.sleep").

Variabel lingkungan yang dikenali:
  BASE_URL         alamat aplikasi (default http://localhost:3000)
  SELENIUM_BROWSER "chrome" (default) atau "firefox"
  HEADLESS         "0" untuk melihat browser (default headless)
  CHROME_BIN       path Chrome non-standar (mis. Chrome for Testing)
"""

import json
import os
import urllib.error
import urllib.request
from pathlib import Path

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

BASE_URL = os.getenv("BASE_URL", "http://localhost:3000")


@pytest.fixture(scope="session", autouse=True)
def prasyarat_auth():
    """
    Menjaga suite dari 'hijau palsu'. Bila endpoint auth aplikasi sudah
    rusak (mis. 500 karena AUTH_SECRET/AUTH_URL di server salah), TC-02,
    TC-03, dan TC-04 masih bisa lulus karena memang mengharapkan pesan
    error, padahal penyebabnya bukan validasi kredensial. Jadi endpoint
    auth diperiksa lebih dulu.
    """
    url = f"{BASE_URL}/api/auth/csrf"
    try:
        with urllib.request.urlopen(url, timeout=25) as resp:
            body = resp.read(400)
    except urllib.error.HTTPError as err:
        body = err.read(400)
        pytest.fail(
            f"Endpoint auth tidak sehat: GET {url} -> HTTP {err.code}\n"
            f"Body: {body.decode('utf-8', 'replace')[:300]}\n"
            "Perbaiki konfigurasi auth di server (AUTH_SECRET, AUTH_URL, "
            "trustHost) sebelum menjalankan pengujian."
        )
    except Exception as err:
        pytest.fail(f"Tidak bisa menghubungi {url}: {err}")

    if b"csrfToken" not in body:
        pytest.fail(
            f"GET {url} tidak mengembalikan csrfToken. Body: "
            f"{json.dumps(body.decode('utf-8', 'replace')[:300])}"
        )


@pytest.hookimpl(wrapper=True, tryfirst=True)
def pytest_runtest_makereport(item, call):
    """Menyimpan hasil tiap fase agar fixture tahu tes gagal atau tidak."""
    rep = yield
    setattr(item, f"rep_{rep.when}", rep)
    return rep


@pytest.fixture()
def driver(request):
    browser = os.getenv("SELENIUM_BROWSER", "chrome").lower()

    if browser == "firefox":
        from selenium.webdriver.firefox.options import Options as FirefoxOptions

        opts = FirefoxOptions()
        if os.getenv("HEADLESS", "1") != "0":
            opts.add_argument("-headless")
        d = webdriver.Firefox(options=opts)
    else:
        opts = Options()
        if os.getenv("HEADLESS", "1") != "0":
            opts.add_argument("--headless=new")
        opts.add_argument("--window-size=1440,900")
        opts.add_argument("--no-sandbox")
        opts.add_argument("--disable-dev-shm-usage")
        opts.add_argument("--disable-gpu")

        binary = os.getenv("CHROME_BIN")
        if binary:
            opts.binary_location = binary
        d = webdriver.Chrome(options=opts)

    d.set_window_size(1440, 900)

    yield d

    # Bukti eksekusi: simpan tangkapan layar bila kasus gagal.
    rep = getattr(request.node, "rep_call", None)
    if rep is not None and rep.failed:
        artifacts = Path(__file__).parent / "artifacts"
        artifacts.mkdir(parents=True, exist_ok=True)
        d.save_screenshot(str(artifacts / f"{request.node.name}.png"))

    d.quit()