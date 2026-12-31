"""Mode d'emploi : une page HTML autonome par langue, affichée dans le jeu et imprimée en PDF (manual/build_pdf.py)."""

import base64
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "manual"))
from texts import T  # noqa: E402

DOWNLOAD = "https://github.com/TheMikeHoogly/blind-test/releases/latest"


def image(path):
    """Image intégrée à la page."""
    kind = "jpeg" if path.suffix == ".jpg" else "png"
    return f"data:image/{kind};base64," + base64.b64encode(path.read_bytes()).decode()


def qr(text):
    """QR code en SVG, avec la même bibliothèque que le jeu."""
    lib = (ROOT / "web/vendor/qrcode.js").read_text(encoding="utf8")
    js = lib + ";const q=qrcode(0,'M');q.addData(%r);q.make();" % text
    js += "process.stdout.write(q.createSvgTag({cellSize:4,margin:12,scalable:true}))"
    return subprocess.run(["node", "-"], input=js, capture_output=True, encoding="utf8", check=True).stdout


def fill(template, values):
    """Remplace les @clés du modèle."""
    keys = "|".join(sorted(values, key=len, reverse=True))
    return re.sub(rf"@({keys})(?![A-Za-z0-9])", lambda m: values[m[1]], template)


def style():
    """Feuille de style commune à tous les manuels."""
    return re.search(r"<style>\n(.*?)</style>", (ROOT / "manual/template.html").read_text(encoding="utf8"), re.S)[1]


def common():
    """Valeurs communes à toutes les langues."""
    return {
        "QR": qr(DOWNLOAD),
        "URL": DOWNLOAD,
        "URLTXT": DOWNLOAD.removeprefix("https://"),
        "HERO": image(ROOT / "manual/hero.jpg"),
        "STYLE": style(),
    }


def pages():
    """{langue: (nom du PDF, page HTML)}"""
    template = (ROOT / "manual/template.html").read_text(encoding="utf8")
    shared = common()
    out = {}
    for lang, (name, texts) in T.items():
        assert set(texts) == set(T["fr"][1]), f"mode d'emploi {lang} : textes manquants ou en trop"
        values = {**shared, **texts, "L": lang, "PHONE": image(ROOT / f"manual/phone_{lang}.png")}
        out[lang] = (name, fill(template, values))
    return out
