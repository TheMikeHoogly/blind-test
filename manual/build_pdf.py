"""Modes d'emploi : une page A4 en PDF par langue. Usage : python3 manual/build_pdf.py <dossier de sortie>   (pip install playwright)"""

import glob, os, re, sys
from playwright.sync_api import sync_playwright

d = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, d)
from texts import T

exe = next(iter(glob.glob("/opt/pw-browsers/chromium-*/chrome-linux*/chrome")), None)
m = open(d + "/template.html", encoding="utf8").read()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=exe)
    for l, (nom, t) in T.items():
        t = {**t, "L": l}
        h = re.sub(r"@(%s)(?![A-Za-z0-9])" % "|".join(sorted(t, key=len, reverse=True)), lambda k: t[k[1]], m)
        f = d + "/_page.html"
        open(f, "w", encoding="utf8").write(h)
        assert set(t) == set(T["fr"][1]) | {"L"}, l
        x = b.new_page()
        x.emulate_media(media="print")
        x.set_viewport_size({"width": 794, "height": 1123})
        x.goto("file://" + f)
        x.wait_for_timeout(300)
        low = x.evaluate("document.querySelector('.help').getBoundingClientRect().bottom")
        print(l, "bas du contenu :", round(low), "sur 1123")
        assert low < 1105, "le texte dépasse la page"
        x.pdf(path=os.path.join(sys.argv[1], nom), prefer_css_page_size=True, print_background=True)
        os.remove(f)
    b.close()
