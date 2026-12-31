"""Dictionnaire des traductions de l'interface.

Les textes sources sont en français, directement dans le code. `data/translations.txt` donne, une ligne par texte,
« français ¦ Deutsch ¦ English ¦ español » ; {0}, {1}… marquent les parties variables. Les noms de pays usuels n'y
figurent pas : ils viennent d'ICU (Intl.DisplayNames, dans Node).

    python3 tools/translations.py      # vérifie le fichier et liste les lieux sans traduction
"""

import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
LANGUAGES = ["de-CH", "en", "es"]


def normalize(text):
    return re.sub(r"\s+", " ", text).strip()


def country_names():
    """Renvoie ({nom français: [de, en, es]}, [tous les lieux de data/countries.txt])."""
    lines = (ROOT / "data/countries.txt").read_text(encoding="utf8").splitlines()
    rows = [line.split("|")[:2] for line in lines if line and not line.startswith("#")]
    js = """
      const rows = %s, out = {};
      const names = %s.map((l) => new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }));
      for (const [code, label] of rows) {
        if (!/^[A-Z]{2}$/.test(code)) continue;
        const t = names.map((n) => n.of(code));
        if (t.every(Boolean)) out[label] = t;
      }
      process.stdout.write(JSON.stringify(out));
    """ % (json.dumps(rows), json.dumps(LANGUAGES))
    run = subprocess.run(["node", "-"], input=js, capture_output=True, encoding="utf8", check=True)
    return json.loads(run.stdout), [label for _, label in rows]


def read_file(path):
    """Lit un fichier « fr ¦ de ¦ en ¦ es » et contrôle chaque ligne."""
    out = {}
    for n, line in enumerate(path.read_text(encoding="utf8").splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        where = f"{path.name}, ligne {n}"
        parts = [normalize(x) for x in line.split("¦")]
        assert len(parts) == 4 and all(parts), f"{where} : il faut 4 textes séparés par ¦ — {line[:80]}"
        variables = [set(re.findall(r"\{t?\d\}", p)) for p in parts]
        assert all(v == variables[0] for v in variables), f"{where} : parties variables différentes"
        assert parts[0] not in out, f"{where} : texte en double"
        out[parts[0]] = parts[1:]
    return out


def dictionary(*extra):
    """Dictionnaire complet : pays, textes de l'interface, puis fichiers supplémentaires éventuels."""
    out = {**country_names()[0], **read_file(ROOT / "data/translations.txt")}
    for path in extra:
        out.update(read_file(path))
    return out


if __name__ == "__main__":
    known = dictionary()
    print(len(known), "textes ; lieux sans traduction :", [x for x in country_names()[1] if x not in known])
