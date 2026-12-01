#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../../.." && pwd)"
APP_NAME="Angkringan Hiphop POS.app"
BUILD_APP="$ROOT_DIR/target/release/bundle/macos/$APP_NAME"
DEST_APP="/Applications/$APP_NAME"

# Cegah Spotlight mengindeks artefak build di dalam target/
mkdir -p "$ROOT_DIR/target"
touch "$ROOT_DIR/target/.metadata_never_index"

cd "$ROOT_DIR/apps/tauri"
npm run tauri -- build

if [ ! -d "$BUILD_APP" ]; then
  echo "Gagal: hasil build $BUILD_APP tidak ditemukan." >&2
  exit 1
fi

rm -rf "$DEST_APP"
ditto "$BUILD_APP" "$DEST_APP"

# Bersihkan salinan .app di target/ agar Spotlight/Launchpad tidak menampilkan 2 aplikasi
rm -rf "$BUILD_APP"
echo "Terpasang di $DEST_APP dan salinan build di target/ telah dibersihkan."
