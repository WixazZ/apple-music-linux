#!/usr/bin/env bash
set -euo pipefail
UUID="apple-music-linux@wixazz.github.io"
gnome-extensions disable "$UUID" 2>/dev/null || true
current="$(gsettings get org.gnome.shell enabled-extensions 2>/dev/null || echo '[]')"
if [[ "$current" == *"'$UUID'"* ]]; then
  new="$(sed -e "s/, '$UUID'//; s/'$UUID', //; s/'$UUID'//" <<<"$current")"
  gsettings set org.gnome.shell enabled-extensions "$new"
fi
rm -rf "${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
echo "Top bar controls removed."
