#!/usr/bin/env bash
# Installs the "Apple Music Controls" GNOME Shell extension (top bar buttons) for the current user.
# Works on any distribution running GNOME 45 or newer.
set -euo pipefail
UUID="apple-music-linux@wixazz.github.io"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$UUID"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"

mkdir -p "$(dirname "$DEST")"
rm -rf "$DEST"
cp -r "$SRC" "$DEST"

# GNOME Shell only discovers new extension files at login (always the case on Wayland),
# so add it to the enabled list now and it loads with the next session.
current="$(gsettings get org.gnome.shell enabled-extensions)"
if [[ "$current" != *"'$UUID'"* ]]; then
  if [[ "$current" == "@as []" || "$current" == "[]" ]]; then new="['$UUID']"; else new="${current%]}, '$UUID']"; fi
  gsettings set org.gnome.shell enabled-extensions "$new"
fi

if [[ "$(gsettings get org.gnome.shell disable-user-extensions 2>/dev/null)" == "true" ]]; then
  echo "⚠ User extensions are turned off in GNOME: turn them on in the Extensions app."
fi
echo "✔ Top bar controls installed. Log out and back in to load them."
