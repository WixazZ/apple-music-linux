#!/usr/bin/env bash
# Removes the desktop launcher. Your session and settings stay in ~/.config/apple-music-linux.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ -d "${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/apple-music-linux@wixazz.github.io" ] && "$DIR/gnome-extension/uninstall.sh"
rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/applications/apple-music-linux.desktop"
echo "Launcher removed. To also sign out and wipe settings: rm -rf ~/.config/apple-music-linux"
