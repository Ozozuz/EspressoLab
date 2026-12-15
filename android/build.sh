#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SDK=${ANDROID_SDK_ROOT:-/tmp/espresso-sdk}
TOOLS="$SDK/build/android-15"
if [ ! -x "$TOOLS/aapt" ]; then TOOLS=$(find "$SDK/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1); fi
ANDROID_JAR=${ANDROID_JAR:-$SDK/platform/android-35/android.jar}
if [ ! -f "$ANDROID_JAR" ]; then ANDROID_JAR="$SDK/platforms/android-35/android.jar"; fi
BUILD="$ROOT/android/.build"
rm -rf "$BUILD/classes" "$BUILD/dex" "$BUILD/assets" "$BUILD/unsigned.apk" "$BUILD/aligned.apk" "$BUILD/classes.jar"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/assets/public" "$ROOT/dist"
cp -r "$ROOT/public/." "$BUILD/assets/public/"
"$TOOLS/aapt" package -f -M "$ROOT/android/AndroidManifest.xml" -S "$ROOT/android/res" -A "$BUILD/assets" -I "$ANDROID_JAR" -F "$BUILD/unsigned.apk"
javac --release 8 -classpath "$ANDROID_JAR" -d "$BUILD/classes" "$ROOT"/android/src/net/espressolab/app/*.java
(cd "$BUILD/classes" && jar cf "$BUILD/classes.jar" .)
"$TOOLS/d8" --min-api 26 --output "$BUILD/dex" "$BUILD/classes.jar"
(cd "$BUILD/dex" && zip -q -u "$BUILD/unsigned.apk" classes.dex)
"$TOOLS/zipalign" -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"
if [ ! -f "$BUILD/debug.keystore" ]; then keytool -genkeypair -keystore "$BUILD/debug.keystore" -storepass android -keypass android -alias espresso -dname 'CN=Espresso Lab Development' -keyalg RSA -keysize 2048 -validity 10000 >/dev/null 2>&1; fi
"$TOOLS/apksigner" sign --ks "$BUILD/debug.keystore" --ks-key-alias espresso --ks-pass pass:android --key-pass pass:android --out "$ROOT/dist/EspressoLab.apk" "$BUILD/aligned.apk"
"$TOOLS/apksigner" verify --verbose "$ROOT/dist/EspressoLab.apk"
