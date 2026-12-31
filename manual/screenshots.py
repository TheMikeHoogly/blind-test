"""Refait les captures du mode d'emploi (manual/phone_*.png) et du README (docs/images/), avec des joueurs inventés.

Usage : python3 manual/screenshots.py <programme>   (pip install playwright)
Rien n'est demandé à Deezer : la musique est simulée et aucune pochette n'apparaît.
"""

import glob
import os
import pathlib
import subprocess
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMAGES = ROOT / "docs/images"
CHROMIUM = next(iter(glob.glob("/opt/pw-browsers/chromium-*/chrome-linux*/chrome")), None)
PLAYERS = [("Max", 1985), ("Lou", 1991), ("Paul", 1968), ("Léa", 2010)]
SILENT = """() => {
  previewResolve = async (s) => ({ src: 'deezer', id: 1, uri: s.id, name: s.title, artists: s.artist, album: '', img: '', dur: 30000 });
  mPlay = async () => {};
  mPause = async () => {};
  lyricsFetch = async () => null;
}"""


def join(browser, device, url, locale, name, year):
    page = browser.new_context(**device, locale=locale).new_page()
    page.goto(url)
    for field, value in (("name", name), ("d", "12"), ("m", "5"), ("y", str(year))):
        page.fill("#f-" + field, value)
    page.click("#f-ok")
    page.click("#f-later")
    return page


def game(browser, device, language, locale):
    """Une partie dans une langue : renvoie les pages de l'écran commun et des téléphones, chanson en cours."""
    host = browser.new_context(viewport={"width": 1440, "height": 810}, locale=locale).new_page()
    host.add_init_script("localStorage.bt_lang = '%s'" % language)
    host.goto("http://127.0.0.1:8777/")
    host.wait_for_selector("#phone-lobby .qr svg")
    url = "http://" + host.inner_text("#phone-lobby .qr-url")
    phones = [join(browser, device, url, locale, *p) for p in (PLAYERS if language == "en" else PLAYERS[:1])]
    host.evaluate(SILENT)
    time.sleep(1.5)
    if language == "en":
        # l'adresse et le QR code de l'image ne mènent nulle part
        time.sleep(5)
        host.evaluate(
            "NET.info.addrs = [{ ip: '192.168.1.20', name: 'Wi-Fi', url: 'http://192.168.1.20:8777/j' }]; netQR(); scrollTo(0, 0)"
        )
        host.screenshot(path=IMAGES / "lobby.png")
    host.evaluate("$('set-visusrc').value = 'sim'")
    host.click("#btn-start")
    phones[0].wait_for_selector("#stop")
    time.sleep(2)
    return host, phones


def main():
    IMAGES.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "BLINDTEST_STATS": tempfile.mkdtemp() + "/parties.json"}
    program = [os.path.abspath(sys.argv[1]), "-no-open"]
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROMIUM,
            args=["--no-proxy-server", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"],
        )
        device = {k: v for k, v in p.devices["iPhone 13"].items() if k != "default_browser_type"}
        device["viewport"] = {"width": 390, "height": 562}
        device["device_scale_factor"] = 4 / 3
        for language, locale in (("fr", "fr-CH"), ("de", "de-CH"), ("es", "es-ES"), ("en", "en-GB")):
            server = subprocess.Popen(program, env=env, stdout=subprocess.DEVNULL)  # sans les joueurs d'avant
            time.sleep(1.2)
            host, phones = game(browser, device, language, locale)
            phones[0].screenshot(path=ROOT / f"manual/phone_{language}.png")
            if language == "en":
                phones[0].screenshot(path=IMAGES / "phone.png")
                for i, phone in enumerate(phones[1:]):
                    phone.click(f'.slot[data-k="{i % 2}"]')
                    phone.locator("[data-o=a]").nth(i).click()
                time.sleep(1)
                host.screenshot(path=IMAGES / "round.png")
            host.evaluate("endGame()")
            for context in browser.contexts:
                context.close()
            server.terminate()
            server.wait()
        browser.close()


if __name__ == "__main__":
    main()
