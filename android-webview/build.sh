#!/usr/bin/env bash
# Invoke from the repo root after npm run inject-graphics.
set -euo pipefail
sdk=${ANDROID_HOME:?Set ANDROID_HOME}
tools=${BUILD_TOOLS:-$sdk/build-tools/35.0.0}
platform="$sdk/platforms/android-35/android.jar"
dir=android-webview
out=${1:-"$dir/out"}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/res/drawable-nodpi" "$tmp/classes" "$out"
cp apps/web/public/favicon/web-app-manifest-192x192.png "$tmp/res/drawable-nodpi/launcher.png"
"$tools/aapt2" compile --dir "$tmp/res" -o "$tmp/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$dir/AndroidManifest.xml" \
  -o "$tmp/game.apk" "$tmp/res.zip"
javac --release 8 -encoding UTF-8 -classpath "$platform" -d "$tmp/classes" "$dir"/*.java
"$tools/d8" --lib "$platform" --min-api 26 --output "$tmp" "$tmp"/classes/io/github/r3111453/pillagefirst/*.class
(cd "$tmp" && zip -q game.apk classes.dex)
"$tools/zipalign" -f 4 "$tmp/game.apk" "$tmp/aligned.apk"
apk="$out/PillageFirst-WebView.apk"
"$tools/apksigner" sign --ks "${WEBVIEW_KEYSTORE:?Set WEBVIEW_KEYSTORE}" \
  --ks-pass env:WEBVIEW_STORE_PASS --out "$apk" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose "$apk"
"$tools/aapt" dump badging "$apk" | grep -E '^(package|sdkVersion|targetSdkVersion|uses-permission|launchable-activity):'
