"""Assemble les deux pages du jeu dans server/web/, d'où « go build » les intègre au programme.

    web/host.html  + css + js + data  ->  server/web/blindtest.html   (l'écran du jeu)
    web/phone.html + css + js         ->  server/web/phone.html       (la console de chaque téléphone)

Chaque page est un seul fichier HTML, sans dépendance : un marqueur /*__NOM__*/ y est remplacé par le contenu voulu.

    python3 tools/build.py [--plugin DOSSIER]

--plugin ajoute une source de musique personnelle : DOSSIER/source.js, DOSSIER/translations.txt
et, si on veut, DOSSIER/manual.html (un manuel de plus, visible seulement sur l'écran du jeu)
(voir « Ajouter une source de musique » dans docs/ARCHITECTURE.md).
"""

import argparse
import json
import pathlib
import re
import subprocess

from manual import common, fill as fill_manual, pages
from translations import dictionary

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Les scripts de la partie, dans l'ordre : ils partagent la même portée, le dernier branche les boutons et démarre.
HOST_SCRIPTS = ["setup", "game", "touch", "effects", "lyrics-sync", "karaoke", "visuals-ui", "share", "events"]


def read(path):
    return (ROOT / path).read_text(encoding="utf8")


def script(name):
    code = read(f"web/js/{name}.js")
    assert "</script" not in code, f"{name}.js : « </script » casserait la page"
    return code


def as_json(value):
    """JSON qui peut être posé dans une balise <script>."""
    return json.dumps(value, ensure_ascii=False).replace("</", "<\\/")


def fill(page, **parts):
    """Remplace chaque marqueur /*__NOM__*/ (et la valeur vide « [] », « {} », « '' » ou « false » qui le suit)."""
    for name, content in parts.items():
        mark = re.compile(r"/\*__%s__\*/\s*(?:\[\]|\{\}|''|false)?" % name)
        assert len(mark.findall(page)) == 1, f"marqueur {name} absent ou en double"
        page = mark.sub(lambda _: content, page)
    return page


def constant(code, name):
    """Extrait la déclaration « const NOM = …; » d'un script."""
    return re.search(r"^const %s\s*=.*?;$" % name, code, re.M | re.S).group(0)


def phone_data(data):
    """Listes dont le téléphone a besoin (pays, genres, avatars, emojis, niveaux), calculées à partir du code du jeu."""
    net, levels = script("net"), script("levels")
    lists = [constant(net, "AVATARS"), constant(net, "EMOS"), constant(levels, "LVI")]
    js = "\n".join([data, *lists]) + """
      const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const places = Object.entries(REGIONS);
      const group = (continent) => {
        const list = places.filter(([, p]) => p.cont === continent);
        list.sort((a, b) => a[1].label.localeCompare(b[1].label, 'fr'));
        const options = list.map(([code, p]) => `<option value="${code}">${esc(p.label)}</option>`);
        return `<optgroup label="${continent}">${options.join('')}</optgroup>`;
      };
      process.stdout.write(JSON.stringify({
        DATA: {
          regions: Object.fromEntries(places.map(([code, p]) => [code, [p.label]])),
          genres: GENRES,
          opts: ['Europe', 'Afrique', 'Amériques', 'Asie', 'Océanie', 'Autre'].map(group).join(''),
        },
        AVATARS, EMOS, LVI,
      }));
    """
    run = subprocess.run(["node", "-"], input=js, capture_output=True, encoding="utf8", check=True)
    return {name: as_json(value) for name, value in json.loads(run.stdout).items()}


def main():
    parser = argparse.ArgumentParser(description="Assemble les pages du jeu")
    parser.add_argument("--plugin", type=pathlib.Path, help="dossier d'une source de musique personnelle")
    plugin = parser.parse_args().plugin

    texts = dictionary(*([plugin / "translations.txt"] if plugin else []))
    i18n = fill(script("i18n"), DICO=as_json(texts))
    data = fill(
        script("data"),
        SONGS_RAW=as_json(read("data/songs.txt")),
        CLASSIC_RAW=as_json(read("data/classical.txt")),
        COUNTRIES_RAW=as_json(read("data/countries.txt")),
    )
    version = re.search(r'version\s*= "(.+?)"', read("server/main.go")).group(1)
    has_own_manual = "true" if plugin and (plugin / "manual.html").exists() else "false"
    host = fill(
        read("web/host.html"),
        VERSION=version,
        CSS=read("web/css/host.css"),
        I18NJS=i18n,
        DATA=data,
        CORE=script("core"),
        MUSIC=script("music"),
        PLUGIN=(plugin / "source.js").read_text(encoding="utf8") if plugin else "",
        VISU=script("visuals"),
        QRCODE=read("web/vendor/qrcode.js"),
        LEVELS=script("levels"),
        NET=script("net"),
        STATS=script("stats"),
        MAIN="\n".join(script(name) for name in HOST_SCRIPTS),
        OWN_MANUAL=has_own_manual,
    )
    phone = fill(
        read("web/phone.html"),
        CSS=read("web/css/phone.css"),
        I18NJS=i18n,
        NOSLEEP=read("web/vendor/nosleep.js"),
        PHONE=fill(script("phone"), **phone_data(data)),
    )

    out = ROOT / "server/web"
    out.mkdir(parents=True, exist_ok=True)
    (out / "blindtest.html").write_text(host, encoding="utf8", newline="\n")
    (out / "phone.html").write_text(phone, encoding="utf8", newline="\n")
    for lang, (_, html) in pages().items():
        (out / f"manual_{lang}.html").write_text(html, encoding="utf8", newline="\n")
    own = plugin and plugin / "manual.html"
    (out / "manual_perso.html").write_text(
        fill_manual(own.read_text(encoding="utf8"), common()) if own and own.exists() else "", encoding="utf8"
    )
    print("pages prêtes :", len(host), len(phone), "(avec source personnelle)" if plugin else "")


if __name__ == "__main__":
    main()
