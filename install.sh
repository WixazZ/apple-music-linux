#!/usr/bin/env bash
# Installs dependencies and adds "Apple Music" to your desktop app launcher.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

command -v npm >/dev/null || { echo "Node.js >= 22.12 and npm are required." >&2; exit 1; }

npm install --no-audit --no-fund
# npm does not always run the postinstall step of a Git dependency: fetch the Electron binary if needed.
[ -x node_modules/electron/dist/electron ] || node node_modules/electron/install.js

if [ ! -f assets/icon.png ]; then
  if command -v magick >/dev/null; then magick -background none assets/icon.svg -resize 512x512 assets/icon.png
  elif command -v rsvg-convert >/dev/null; then rsvg-convert -w 512 -h 512 assets/icon.svg -o assets/icon.png
  else echo "warning: install ImageMagick or librsvg to generate assets/icon.png" >&2; fi
fi

ELECTRON="$DIR/node_modules/electron/dist/electron"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APPS"
sed -e "s#@ELECTRON@#$ELECTRON#g" -e "s#@DIR@#$DIR#g" apple-music-linux.desktop.in > "$APPS/apple-music-linux.desktop"
update-desktop-database "$APPS" 2>/dev/null || true
echo "✔ Installed. Look for \"Apple Music\" in your app launcher."

# GNOME (any distribution): previous / play-pause / next buttons in the top bar.
if [[ "${XDG_CURRENT_DESKTOP:-}" == *GNOME* ]] && command -v gnome-shell >/dev/null && [[ "${1:-}" != "--no-gnome-extension" ]]; then
  ./gnome-extension/install.sh
fi
