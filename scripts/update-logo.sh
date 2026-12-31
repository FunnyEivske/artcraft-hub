#!/usr/bin/env bash
set -euo pipefail

# Updates the OpenArt Hub logo across the frontend, README, Windows, macOS, Linux,
# Android, and iOS icon sets in one command.
#
# Usage:
#   ./scripts/update-logo.sh [path/to/new-logo.png|svg]

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DEFAULT="${ROOT_DIR}/branding/logo-source.png"
INPUT="${1:-${SRC_DEFAULT}}"

if [[ ! -f "${INPUT}" ]]; then
  echo "ERROR: Logo file not found: ${INPUT}" >&2
  exit 1
fi

mkdir -p "${ROOT_DIR}/branding" "${ROOT_DIR}/public"

if [[ "$(realpath "${INPUT}")" != "$(realpath "${SRC_DEFAULT}" 2>/dev/null || echo "")" ]]; then
  cp "${INPUT}" "${SRC_DEFAULT}"
fi

# Update web/React runtime logo (BrandLogo.tsx and index.html favicon read /logo.png first)
cp "${SRC_DEFAULT}" "${ROOT_DIR}/public/logo.png"

# Regenerate all platform icons (Windows .ico, macOS .icns, Linux PNGs, Android mipmaps, iOS)
cd "${ROOT_DIR}"
./node_modules/.bin/tauri icon "${SRC_DEFAULT}"

echo "Updated OpenArt Hub logo across all platforms."
echo "README.md automatically displays ./src-tauri/icons/128x128@2x.png."
