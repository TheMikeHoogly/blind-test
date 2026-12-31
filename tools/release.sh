#!/bin/bash
# Construit tout ce qui se partage : programme Windows, paquets Windows et Mac, app Android, modes d'emploi en PDF.
#
#   bash tools/release.sh [dossier de sortie]        (par défaut : dist/)
#
# Requis : Go 1.24, Node, zip, python3 avec playwright (PDF).
# Facultatif, sinon l'étape est sautée :
#   RCODESIGN  chemin de rcodesign (cargo install apple-codesign) : app Mac universelle, signée « ad hoc »
#   KEYSTORE, KSPASS  clé de signature Android et son mot de passe (voir android/build.sh). Gardez toujours la même :
#                     un téléphone refuse une mise à jour signée avec une autre clé. Ne la mettez jamais dans le dépôt.
set -eu
cd "$(dirname "$0")/.."
ROOT="$PWD"
OUT="${1:-dist}"; mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
TMP="$(mktemp -d)"
GO="${GO:-go}"
export CGO_ENABLED=0 GOTOOLCHAIN=local
VERSION="$(sed -n 's/^\tversion *= "\(.*\)"$/\1/p' server/main.go)"
build() { (cd server && GOOS=$1 GOARCH=$2 "$GO" build -trimpath -ldflags="-s -w" -o "$3" .); }

echo "== Blind Test $VERSION : pages et modes d'emploi"
python3 tools/build.py
python3 manual/build_pdf.py "$OUT"

echo "== Windows"
build windows amd64 "$OUT/BlindTest.exe"
mkdir "$TMP/BlindTest"
cp "$OUT/BlindTest.exe" "$OUT"/*.pdf LICENSE THIRD_PARTY.md "$TMP/BlindTest/"
(cd "$TMP" && zip -qrX BlindTest_Windows.zip BlindTest && mv -f BlindTest_Windows.zip "$OUT/")

if [ -n "${RCODESIGN:-}" ]; then
  echo "== Mac (Apple Silicon et Intel)"
  APP="$TMP/Blind Test/Blind Test.app"
  mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
  build darwin arm64 "$TMP/mac_arm64"
  build darwin amd64 "$TMP/mac_amd64"
  "$RCODESIGN" macho-universal-create -o "$APP/Contents/MacOS/BlindTest" "$TMP/mac_arm64" "$TMP/mac_amd64"
  chmod 755 "$APP/Contents/MacOS/BlindTest"
  cp packaging/Info.plist "$APP/Contents/"
  cp packaging/icon.icns "$APP/Contents/Resources/"
  "$RCODESIGN" sign "$APP"
  cp "$OUT"/*.pdf LICENSE THIRD_PARTY.md "$TMP/Blind Test/"
  (cd "$TMP" && zip -qrX BlindTest_Mac.zip "Blind Test" && mv -f BlindTest_Mac.zip "$OUT/")
else
  echo "== Mac : sauté (RCODESIGN absent)"
fi

if [ -n "${KEYSTORE:-}" ]; then
  echo "== Android"
  CODE="$(echo "$VERSION" | awk -F. '{print $1 * 100 + $2}')"
  bash "$ROOT/android/build.sh" "$OUT/BlindTest_Android.apk" "$VERSION" "$CODE"
else
  echo "== Android : sauté (KEYSTORE absent)"
fi

(cd "$OUT" && sha256sum ./*.exe ./*.zip ./*.apk ./*.pdf 2>/dev/null | sed 's# \./# #' > SHA256SUMS.txt || true)
echo "Terminé : $OUT"
