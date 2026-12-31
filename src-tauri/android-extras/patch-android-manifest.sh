#!/usr/bin/env bash
set -euo pipefail

# Injects REQUEST_INSTALL_PACKAGES and FileProvider (com.openart.hub.fileprovider)
# into the generated Tauri Android project so OpenArt Hub Android can safely hand
# SHA-256-verified APKs to the Android 16 package installer.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APP_MAIN="${ROOT_DIR}/src-tauri/gen/android/app/src/main"
MANIFEST="${APP_MAIN}/AndroidManifest.xml"
XML_DIR="${APP_MAIN}/res/xml"
FILE_PATHS_SRC="${ROOT_DIR}/src-tauri/android-extras/file_paths.xml"

if [[ ! -f "${MANIFEST}" ]]; then
  echo "ERROR: AndroidManifest.xml not found at ${MANIFEST}. Run 'npx tauri android init --ci' first." >&2
  exit 1
fi

mkdir -p "${XML_DIR}"
cp "${FILE_PATHS_SRC}" "${XML_DIR}/file_paths.xml"

python3 - "${MANIFEST}" <<'PY'
import sys
from pathlib import Path

manifest_path = Path(sys.argv[1])
text = manifest_path.read_text(encoding="utf-8")

perm = '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />'
if "REQUEST_INSTALL_PACKAGES" not in text:
    if "<application" in text:
        text = text.replace("<application", f"{perm}\n    <application", 1)
    else:
        raise SystemExit("ERROR: <application tag not found in AndroidManifest.xml")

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
print(f"Patched {manifest_path} with REQUEST_INSTALL_PACKAGES and FileProvider.")
PY
