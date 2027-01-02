#!/usr/bin/env bash
set -euo pipefail

# Patches the generated Tauri Android project for OpenArt Hub:
# 1. Adds INTERNET & REQUEST_INSTALL_PACKAGES permissions
# 2. Adds <queries> for Krita and all com.openart.* apps (Android 11+ package visibility)
# 3. Adds FileProvider (com.openart.hub.fileprovider) + file_paths.xml
# 4. Installs custom MainActivity.kt (WindowInsets safe areas, writable filesDir export,
#    FileProvider APK installer, app launcher, and package version detection bridge)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APP_MAIN="${ROOT_DIR}/src-tauri/gen/android/app/src/main"
MANIFEST="${APP_MAIN}/AndroidManifest.xml"
XML_DIR="${APP_MAIN}/res/xml"
FILE_PATHS_SRC="${ROOT_DIR}/src-tauri/android-extras/file_paths.xml"
MAIN_ACTIVITY_SRC="${ROOT_DIR}/src-tauri/android-extras/MainActivity.kt"
MAIN_ACTIVITY_DST="${APP_MAIN}/java/com/openart/hub/MainActivity.kt"
MONO_ICON_SRC="${ROOT_DIR}/src-tauri/android-extras/ic_launcher_monochrome.png"
DRAWABLE_XXXHDPI="${APP_MAIN}/res/drawable-xxxhdpi"
ANYDPI_DIR="${APP_MAIN}/res/mipmap-anydpi-v26"

if [[ ! -f "${MANIFEST}" ]]; then
  echo "ERROR: AndroidManifest.xml not found at ${MANIFEST}. Run 'npx tauri android init --ci' first." >&2
  exit 1
fi

mkdir -p "${XML_DIR}" "$(dirname "${MAIN_ACTIVITY_DST}")" "${DRAWABLE_XXXHDPI}"
cp "${FILE_PATHS_SRC}" "${XML_DIR}/file_paths.xml"
cp "${MAIN_ACTIVITY_SRC}" "${MAIN_ACTIVITY_DST}"
echo "Installed custom MainActivity.kt -> ${MAIN_ACTIVITY_DST}"

# Install Android 13+ Material You 2-tone <monochrome> themed launcher icon
if [[ -f "${MONO_ICON_SRC}" ]]; then
  cp "${MONO_ICON_SRC}" "${DRAWABLE_XXXHDPI}/ic_launcher_monochrome.png"
  python3 - "${ANYDPI_DIR}" <<'PY'
import sys
from pathlib import Path

anydpi = Path(sys.argv[1])
if anydpi.is_dir():
    mono_line = '    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />'
    for name in ["ic_launcher.xml", "ic_launcher_round.xml"]:
        xml_path = anydpi / name
        if not xml_path.is_file():
            continue
        text = xml_path.read_text(encoding="utf-8")
        if "<monochrome" not in text and "</adaptive-icon>" in text:
            text = text.replace("</adaptive-icon>", f"{mono_line}\n</adaptive-icon>", 1)
            xml_path.write_text(text, encoding="utf-8")
            print(f"Injected <monochrome> themed icon into {xml_path}")
PY
fi

python3 - "${MANIFEST}" <<'PY'
import sys
from pathlib import Path

manifest_path = Path(sys.argv[1])
text = manifest_path.read_text(encoding="utf-8")

# 1. Permissions
for perm_name in [
    "android.permission.INTERNET",
    "android.permission.REQUEST_INSTALL_PACKAGES",
    "android.permission.POST_NOTIFICATIONS",
]:
    if perm_name not in text:
        line = f'    <uses-permission android:name="{perm_name}" />'
        if "<application" in text:
            text = text.replace("<application", f"{line}\n    <application", 1)
        else:
            raise SystemExit("ERROR: <application tag not found in AndroidManifest.xml")

# 2. Android 11+ package visibility queries for Krita & all OpenArt creative apps
packages = [
    "org.krita",
    "org.blender.blender",
    "com.openart.blockbench",
    "com.openart.vectorcraft",
    "com.openart.photocraft",
    "com.openart.anicraft",
    "com.openart.texturecraft",
    "com.openart.materialcraft",
    "com.openart.filmcraft",
    "com.openart.lightcraft",
    "com.openart.pdfcraft",
    "com.openart.effectcraft",
    "com.openart.designcraft",
    "com.openart.figcraft",
    "com.openart.soundcraft",
    "com.openart.cadcraft",
    "com.openart.wordcraft",
    "com.openart.deckcraft",
    "com.openart.gridcraft",
]
if "com.openart.vectorcraft" not in text:
    pkg_lines = "\n".join(f'        <package android:name="{p}" />' for p in packages)
    queries_block = f"    <queries>\n{pkg_lines}\n    </queries>"
    if "<application" in text:
        text = text.replace("<application", f"{queries_block}\n    <application", 1)

# 2b. Enable largeHeap on Android so large downloads/WebView never hit tight default heap limits
if 'android:largeHeap="true"' not in text:
    text = text.replace("<application", '<application\n        android:largeHeap="true"', 1)

# 3. FileProvider for handing SHA-256-verified APKs safely to Android installer
provider = """        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="com.openart.hub.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>"""

if "com.openart.hub.fileprovider" not in text:
    if "</application>" in text:
        text = text.replace("</application>", f"{provider}\n    </application>", 1)
    else:
        raise SystemExit("ERROR: </application> tag not found in AndroidManifest.xml")

manifest_path.write_text(text, encoding="utf-8")
print(f"Patched {manifest_path} with permissions, <queries>, and FileProvider.")
PY
