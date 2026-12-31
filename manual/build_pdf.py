"""Modes d'emploi en PDF : une page A4 par langue.

Usage : python3 manual/build_pdf.py <dossier de sortie>   (pip install playwright)
"""

import glob
import pathlib
import sys
import tempfile

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "tools"))
from manual import pages  # noqa: E402

CHROMIUM = next(iter(glob.glob("/opt/pw-browsers/chromium-*/chrome-linux*/chrome")), None)
PAGE = 1123  # hauteur d'une page A4 en pixels


def print_pdf(browser, html, target, sheets=1):
    """Imprime une page HTML ; refuse un texte qui déborde ou une image absente."""
    with tempfile.NamedTemporaryFile("w", suffix=".html", encoding="utf8", delete=False) as f:
        f.write(html)
    page = browser.new_page(viewport={"width": 794, "height": PAGE})
    page.emulate_media(media="print")
    page.goto("file://" + f.name)
    page.wait_for_timeout(300)
    bottom = page.evaluate("document.body.lastElementChild.getBoundingClientRect().bottom")
    print(target.name, ": bas du contenu", round(bottom), "sur", PAGE * sheets)
    assert bottom < PAGE * sheets - 14, "le texte dépasse la page"
    assert page.evaluate("[...document.images].every((i) => i.naturalWidth > 0)"), "image absente"
    page.pdf(path=target, prefer_css_page_size=True, print_background=True)
    page.close()
    pathlib.Path(f.name).unlink()


if __name__ == "__main__":
    out = pathlib.Path(sys.argv[1])
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROMIUM)
        for name, html in pages().values():
            print_pdf(browser, html, out / name)
        browser.close()
