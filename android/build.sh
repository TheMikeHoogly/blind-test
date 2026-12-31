#!/bin/bash
# Construit l'APK Android. Requis (Ubuntu) : aapt android-sdk-platform-23 apksigner zipalign dalvik-exchange, un JDK, Go.
# SHARE_APK=… : version personnelle seulement, l'APK publique que l'app donnera à partager à la place d'elle-même.
# Usage : KEYSTORE=… KSPASS=… bash build.sh <sortie.apk> <version> <numéro de version>
set -eu
cd "$(dirname "$0")"; T="$(mktemp -d)"; GO="${GO:-go}"; J=/usr/lib/android-sdk/platforms/android-23/android.jar
mkdir -p "$T/gen" "$T/cls" "$T/apk/lib/arm64-v8a"
(cd ../server && CGO_ENABLED=0 GOOS=android GOARCH=arm64 GOFLAGS=-trimpath GOTOOLCHAIN=local "$GO" build -ldflags="-s -w" -o "$T/apk/lib/arm64-v8a/libblindtest.so" .)
ASSETS=(); if [ -n "${SHARE_APK:-}" ]; then mkdir "$T/assets"; cp "$SHARE_APK" "$T/assets/share.apk"; ASSETS=(-A "$T/assets"); fi
aapt package -f -m "${ASSETS[@]}" -J "$T/gen" -M AndroidManifest.xml -S res -I "$J" -F "$T/base.apk" --min-sdk-version 24 --target-sdk-version 33 --version-code "$3" --version-name "$2"
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$J" -d "$T/cls" $(find java "$T/gen" -name '*.java') 2>&1 | grep -v "^Picked up\|^warning\|^Note\|warnings\?$" || true
dalvik-exchange --dex --min-sdk-version=24 --output="$T/apk/classes.dex" "$T/cls"
(cd "$T/apk" && aapt add "$T/base.apk" classes.dex lib/arm64-v8a/libblindtest.so > /dev/null)
zipalign -f -p 4 "$T/base.apk" "$T/al.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KSPASS" --out "$1" "$T/al.apk"
apksigner verify --min-sdk-version 24 --print-certs "$1" | head -2
