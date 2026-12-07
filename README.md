<div align="center">

<img src="assets/icon.png" width="128" alt="App icon">

# Apple Music for Linux

**An unofficial Apple Music desktop app for Linux that feels like the Music app on macOS.**

Mac-style menus and keyboard shortcuts, a floating MiniPlayer, native media controls,
and music that keeps playing when you close the window.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: Linux](https://img.shields.io/badge/platform-Linux-informational?logo=linux&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-castlabs%20%2B%20Widevine-47848F?logo=electron&logoColor=white)
![Status: unofficial](https://img.shields.io/badge/Apple-not%20affiliated-lightgrey?logo=apple)

<img src="docs/screenshot.png" width="820" alt="Main window">

</div>

---

## Table of contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Top bar controls](#top-bar-controls)
- [MiniPlayer](#miniplayer)
- [Command-line and launcher actions](#command-line-and-launcher-actions)
- [How it works](#how-it-works)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Disclaimer](#disclaimer)
- [License](#license)

## Features

- 🎵 **The full Apple Music catalog and your library**: playlists, radio and lyrics.
- ⌨️ **macOS keyboard shortcuts**: Space to play or pause, Ctrl + arrows for tracks and volume, Ctrl + F to search, and more.
- 🗂️ **Mac-style menu bar**: File, Edit, Controls, View, Window, Help. Press <kbd>Alt</kbd> to show it.
- 🪟 **MiniPlayer**: a square, always-on-top artwork window with controls that appear on hover, one click away from the player bar or the full-screen player.
- 🎛️ **Controls in the top bar**: previous, play/pause and next right in the GNOME top bar, with no menu to open (bundled extension). KDE, Cinnamon and XFCE use their built-in widgets.
- 🎧 **Native media controls (MPRIS)**: your desktop's media widget and your keyboard's media keys work on every distribution.
- 🔔 **Track change notifications** with album artwork. You can turn them off.
- ▶️ **Keeps playing when the window is closed**, like on macOS. Launch the app again to bring it back.
- 🌗 **Follows the system light or dark theme**, and remembers window size and position.
- 🌍 **Localized by Apple**: the interface uses your system language and your country's storefront.
- 🔒 **Single instance with an isolated profile**: your session lives in `~/.config/apple-music-linux`.

## Requirements

| | |
|---|---|
| **OS** | Any Linux distribution with a desktop (developed on Fedora / GNOME; X11 and Wayland) |
| **Node.js** | ≥ 22.12 with npm, plus git |
| **Subscription** | An active Apple Music subscription to play full tracks |
| **Optional** | ImageMagick or librsvg (only to regenerate the icon); the [AppIndicator](https://extensions.gnome.org/extension/615/appindicator-support/) GNOME extension for a tray icon |

## Installation

### 1. Install Node.js and git

| Distribution | Command |
|---|---|
| Fedora | `sudo dnf install nodejs npm git` |
| Arch Linux, Manjaro, EndeavourOS | `sudo pacman -S nodejs npm git` |
| Ubuntu, Debian, Linux Mint, Pop!_OS | Their packaged Node.js is too old: use [nvm](https://github.com/nvm-sh/nvm) (below) and `sudo apt install git` |
| Any other distribution | [nvm](https://github.com/nvm-sh/nvm): `nvm install 22` |

Check with `node --version`: it must print `v22.12` or newer.

### 2. Install the app

```bash
git clone https://github.com/WixazZ/apple-music-linux.git
cd apple-music-linux
./install.sh
```

`install.sh` installs the dependencies, downloads the Widevine-enabled Electron build, and adds
**Apple Music** to your app launcher. On GNOME it also installs the [top bar controls](#top-bar-controls)
(skip them with `./install.sh --no-gnome-extension`).

Open the app, click **Sign In** at the bottom of the sidebar, and you're set.

To run it without installing a launcher:

```bash
npm install && npm start
```

To uninstall:

```bash
./uninstall.sh                      # removes the launcher and the GNOME top bar controls
rm -rf ~/.config/apple-music-linux  # optional: signs you out and wipes settings
```

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| <kbd>Space</kbd> | Play / Pause (ignored while typing) |
| <kbd>Ctrl</kbd> + <kbd>→</kbd> | Next track |
| <kbd>Ctrl</kbd> + <kbd>←</kbd> | Previous track (restarts the current track after 3 s) |
| <kbd>Ctrl</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> | Volume up / down |
| <kbd>Ctrl</kbd> + <kbd>F</kbd> | Search |
| <kbd>Ctrl</kbd> + <kbd>[</kbd> / <kbd>]</kbd> | Back / Forward |
| <kbd>Ctrl</kbd> + <kbd>1</kbd> … <kbd>7</kbd> | Home, New, Radio, Recently Added, Songs, Albums, Artists |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | Toggle MiniPlayer |
| <kbd>Ctrl</kbd> + <kbd>0</kbd> | Show the main window |
| <kbd>Ctrl</kbd> + <kbd>W</kbd> | Close the window (music keeps playing) |
| <kbd>Ctrl</kbd> + <kbd>Q</kbd> | Quit |
| <kbd>F1</kbd> | Show all shortcuts |

## Top bar controls

Control playback from your desktop's panel without opening the app or any menu.

| Desktop | How |
|---|---|
| **GNOME** (Fedora, Ubuntu, Debian, Arch, openSUSE…) | Installed by `install.sh`: artwork, title, ⏮ ⏯ ⏭ in the top bar. **Log out and back in once** after installing. Click the title to open the app. |
| **KDE Plasma** | Right-click the panel → *Add Widgets…* → drag **Media Player** onto the panel. |
| **Cinnamon** (Linux Mint) | The **Sound** applet in the panel shows the player controls. |
| **XFCE** | Add the **PulseAudio Plugin** to the panel: its menu shows the player controls. |
| **Any desktop** | Media keys (⏯ ⏭ ⏮) work everywhere. The tray icon shows a menu where the desktop supports tray icons. |

The GNOME extension is also published as a zip in every [release](https://github.com/WixazZ/apple-music-linux/releases):

```bash
gnome-extensions install --force apple-music-linux@wixazz.github.io.shell-extension.zip
```

The controls show up as soon as a track is loaded and hide when the app is closed.

## MiniPlayer

<img src="docs/miniplayer.png" width="220" align="right" alt="MiniPlayer">

Press <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>, or click the MiniPlayer button (▣) in the player bar
or in the top-right corner of the full-screen player, to swap the main window for a compact, always-on-top player,
just like on the Mac.

- Album artwork fills the window. Hover to show the title, controls and progress bar.
- Click the progress bar to seek. Drag the top of the window to move it, and resize it from the edges.
- ✕, ⤢ or <kbd>Esc</kbd> closes the MiniPlayer and brings the full window back.
- Its size and position are remembered.

<br clear="right">

## Command-line and launcher actions

A second launch never opens a second window: it forwards the command to the running instance.
The same actions show up when you right-click the launcher icon.

```bash
electron . --play-pause   # toggle playback
electron . --next         # next track
electron . --previous     # previous track
electron . --mini         # toggle the MiniPlayer
```

From the installed launcher, use `node_modules/electron/dist/electron /path/to/apple-music-linux --next`,
or bind those commands to custom keyboard shortcuts in your desktop settings.

## How it works

```
┌───────────────────────────── Electron (castlabs build, Widevine CDM) ─────────────────────────────┐
│                                                                                                   │
│  main.js ── menus · shortcuts · tray · notifications · window state · single instance            │
│     │  ▲                                                                                          │
│     │  │ IPC (playback state)                                                                     │
│     ▼  │                                                                                          │
│  ┌──────────────── music.apple.com ────────────────┐        ┌──────── MiniPlayer ────────┐       │
│  │  inject.js ── drives MusicKit (play, seek, …)    │ ─────▶ │ mini.html / mini.js        │       │
│  │  theme.css ── macOS-style tweaks                  │ state  │ artwork · controls · seek  │       │
│  └──────────────────────────────────────────────────┘        └────────────────────────────┘       │
└───────────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Playback**: Apple Music streams are DRM-protected. The [castlabs Electron](https://github.com/castlabs/electron-releases)
  build ships the Widevine CDM that stock Electron lacks, so the official web player plays full tracks.
- **Control**: `src/inject.js` runs inside the page, reads the state of Apple's MusicKit player twice a second,
  and exposes commands (play, next, seek, volume, shuffle, repeat, navigation) to the main process.
- **Interface**: the main window is Apple's own web player. Everything around it (menus, shortcuts, MiniPlayer,
  tray, notifications, launcher actions) is native to this app.
- **One player only**: a second launch reuses the running instance, music.apple.com links always open in the main window,
  Apple ID sign-in popups stay in the app, and links outside Apple's domains open in your default browser.

### Project structure

```
apple-music-linux/
├── src/
│   ├── main.js            # Main process: windows, menus, shortcuts, tray, notifications
│   ├── preload.js         # Bridge from the page to the main process
│   ├── inject.js          # Runs in music.apple.com and drives MusicKit
│   ├── theme.css          # Visual tweaks (macOS-style scrollbars, …)
│   └── mini/              # MiniPlayer window (HTML, CSS, JS, preload)
├── gnome-extension/       # GNOME Shell extension for the top bar controls (MPRIS over D-Bus)
├── assets/                # App icon (SVG source + PNG)
├── docs/                  # README screenshots
├── apple-music-linux.desktop.in
├── install.sh
└── uninstall.sh
```

## Troubleshooting

<details>
<summary><b>Tracks won't play, or only 30-second previews play</b></summary>

- Make sure you're signed in with an account that has an active Apple Music subscription.
- The Widevine CDM downloads on first launch. Check the terminal output of `npm start` for
  `Widevine Content Decryption Module` with status `new` or `updated`.
- Run `npm run selftest`: it should print `widevine=ok`.
</details>

<details>
<summary><b>The top bar controls don't show up on GNOME</b></summary>

- Log out and back in once after installing: GNOME only loads new extensions at login.
- Play something: the controls stay hidden until a track is loaded.
- Check that it's enabled: `gnome-extensions info apple-music-linux@wixazz.github.io` should print `State: ACTIVE`.
  If needed, open the **Extensions** app and turn on *Apple Music Controls* and user extensions.
</details>

<details>
<summary><b>No tray icon on GNOME</b></summary>

GNOME doesn't show tray icons by default. Install the
[AppIndicator and KStatusNotifierItem Support](https://extensions.gnome.org/extension/615/appindicator-support/) extension.
Without it, everything else works: relaunch the app from the launcher to bring the window back.
</details>

<details>
<summary><b>`node_modules/electron/dist` is missing after `npm install`</b></summary>

npm sometimes skips the postinstall step of Git dependencies. `install.sh` handles this; manually, run:

```bash
node node_modules/electron/install.js
```
</details>

<details>
<summary><b>The interface is in the wrong language or country</b></summary>

The language comes from your system locale (`LANG`). Once you're signed in, Apple uses your account's storefront.
</details>

## Development

```bash
npm start          # run the app
npm run selftest   # automated check: Widevine, MusicKit, injection, plus screenshots of both windows
```

- `AML_START_URL=https://music.apple.com/us/new` opens a specific page at launch.
- The self-test runs in a throwaway profile and never touches your real session.
- DevTools: **View → Toggle Developer Tools** (<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>I</kbd>).

Contributions are welcome. Apple changes its web player regularly, so selector and MusicKit fixes are especially useful.

## Disclaimer

This is an independent, unofficial project. It is **not affiliated with, endorsed by, or sponsored by Apple Inc.**
Apple, Apple Music and iTunes are trademarks of Apple Inc. registered in the U.S. and other countries.
This app only displays Apple's official web player (music.apple.com) and requires your own subscription.
It does not download, store or redistribute any content.

## License

[MIT](LICENSE) © 2026 Alexis Paradiso
