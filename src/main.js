'use strict';
const {
  app, BrowserWindow, components, ipcMain, Menu, Tray, nativeImage,
  shell, Notification, nativeTheme, dialog, net, session,
} = require('electron');
const path = require('path');
const fs = require('fs');

const COUNTRY = ((process.env.LANG || '').match(/^[a-z]{2}_([A-Z]{2})/) || [])[1];
const START_URL = COUNTRY ? 'https://music.apple.com/' + COUNTRY.toLowerCase() + '/home' : 'https://music.apple.com/';
const ALLOWED_HOSTS = [/(^|\.)apple\.com$/, /(^|\.)mzstatic\.com$/, /(^|\.)icloud\.com$/, /(^|\.)apple-cloudkit\.com$/];
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');
const SELFTEST = process.env.AML_SELFTEST === '1';
const startMini = process.argv.includes('--mini');

// Apple Music UI language follows the system locale (fr_FR.UTF-8 → fr-FR).
// Build an Accept-Language list shaped like a real browser's: "fr-FR,fr,en-US,en".
const sysLang = (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || '').split('.')[0].replace('_', '-');
const ACCEPT_LANGUAGES = [...new Set(
  (/^[a-z]{2}(-[A-Z]{2})?$/.test(sysLang) ? [sysLang, sysLang.split('-')[0]] : []).concat(['en-US', 'en']),
)].join(',');

// The self-test runs in a throwaway profile so it never touches (or collides with) the real session.
app.setPath('userData', SELFTEST
  ? fs.mkdtempSync(path.join(require('os').tmpdir(), 'aml-selftest-'))
  : path.join(app.getPath('appData'), 'apple-music-linux'));
// music.apple.com rejects "Electron" user agents: present ourselves as plain Chrome.
app.userAgentFallback = app.userAgentFallback
  .replace(/ Electron\/\S+/, '')
  .replace(new RegExp(' ' + app.getName().replace(/\s+/g, '') + '\\/\\S+', 'i'), '')
  .replace(/ apple-music-linux\/\S+/i, '');

// ---------- persisted settings ----------
const CONFIG_FILE = path.join(app.getPath('userData'), 'config.json');
const config = Object.assign(
  { bounds: { width: 1280, height: 820 }, miniBounds: null, notifications: true, lastUrl: START_URL },
  (() => { try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch { return {}; } })(),
);
function saveConfig() {
  try { fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true }); fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2)); } catch {}
}

let win = null, mini = null, tray = null, quitting = false;
let state = { ready: false, playing: false, title: '', artist: '', album: '', artwork: null, id: null, time: 0, duration: 0 };

const isAllowed = (u) => { try { const h = new URL(u).hostname; return ALLOWED_HOSTS.some((r) => r.test(h)); } catch { return false; } };

// ---------- commands sent to the page's MusicKit player ----------
function cmd(name, arg) {
  if (!win || win.isDestroyed()) return;
  win.webContents.executeJavaScript('window.__aml && window.__aml.cmd(' + JSON.stringify(name) + ',' + JSON.stringify(arg ?? null) + ')').catch(() => {});
}

// ---------- main window ----------
function createMainWindow() {
  win = new BrowserWindow({
    ...config.bounds,
    minWidth: 900, minHeight: 560,
    title: 'Music',
    icon: ICON,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f1f1f' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true,
      // Run the preload in iframes too: Apple's sign-in form is an idmsa.apple.com iframe.
      nodeIntegrationInSubFrames: true,
      additionalArguments: ['--aml-langs=' + ACCEPT_LANGUAGES],
    },
  });
  if (config.maximized) win.maximize();
  win.once('ready-to-show', () => { if (!startMini && !SELFTEST) win.show(); });
  if (SELFTEST) win.webContents.setAudioMuted(true);

  const css = fs.readFileSync(path.join(__dirname, 'theme.css'), 'utf8');
  const inject = fs.readFileSync(path.join(__dirname, 'inject.js'), 'utf8');
  win.webContents.on('dom-ready', () => {
    win.webContents.insertCSS(css).catch(() => {});
    win.webContents.executeJavaScript(inject).catch(() => {});
  });

  win.webContents.on('will-navigate', (e, url) => {
    if (!isAllowed(url)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
  });
  win.webContents.on('did-navigate-in-page', (_e, url) => { if (/music\.apple\.com/.test(url)) config.lastUrl = url; });

  const remember = () => {
    if (win.isDestroyed()) return;
    config.maximized = win.isMaximized();
    if (!config.maximized && !win.isFullScreen()) config.bounds = win.getBounds();
  };
  win.on('resize', remember);
  win.on('move', remember);

  // Like on macOS: closing the window keeps the music playing.
  win.on('close', (e) => {
    if (!quitting) { e.preventDefault(); win.hide(); }
  });

  const override = process.env.AML_START_URL;
  win.loadURL(override && isAllowed(override) ? override : isAllowed(config.lastUrl) ? config.lastUrl : START_URL);
}

// There must only ever be one player. Applied to every webContents, popups included:
// - music.apple.com links open in the main window instead of spawning a second player;
// - other Apple pages (Apple ID sign-in, account) open in a small popup;
// - everything else opens in the default browser.
function windowOpenPolicy({ url }) {
  let host = '';
  try { host = new URL(url).hostname; } catch {}
  if (host === 'music.apple.com') {
    if (win && !win.isDestroyed()) { win.loadURL(url); showMain(); }
    return { action: 'deny' };
  }
  if (isAllowed(url)) {
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 520, height: 720, autoHideMenuBar: true, parent: win || undefined, icon: ICON,
        webPreferences: { contextIsolation: true, sandbox: true },
      },
    };
  }
  if (/^https?:/.test(url)) shell.openExternal(url);
  return { action: 'deny' };
}
app.on('web-contents-created', (_e, wc) => wc.setWindowOpenHandler(windowOpenPolicy));

function showMain() {
  if (mini && !mini.isDestroyed()) mini.hide();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

// ---------- MiniPlayer ----------
function toggleMini() {
  if (mini && !mini.isDestroyed() && mini.isVisible()) { showMain(); return; }
  if (!mini || mini.isDestroyed()) {
    const b = config.miniBounds || { width: 300, height: 300 };
    mini = new BrowserWindow({
      ...b, minWidth: 220, minHeight: 220, maxWidth: 600, maxHeight: 600,
      frame: false, resizable: true, alwaysOnTop: true, skipTaskbar: false,
      title: 'MiniPlayer', icon: ICON, show: false, backgroundColor: '#000000',
      webPreferences: { preload: path.join(__dirname, 'mini', 'preload.js'), contextIsolation: true, sandbox: true },
    });
    mini.setAspectRatio(1);
    mini.loadFile(path.join(__dirname, 'mini', 'mini.html'));
    mini.webContents.on('did-finish-load', () => mini.webContents.send('state', state));
    const rememberMini = () => { if (!mini.isDestroyed()) config.miniBounds = mini.getBounds(); };
    mini.on('resize', rememberMini); mini.on('move', rememberMini);
    mini.on('close', (e) => { if (!quitting) { e.preventDefault(); showMain(); } });
    mini.once('ready-to-show', () => { if (!SELFTEST) mini.show(); });
  } else if (!SELFTEST) {
    mini.show();
  }
  if (win) win.hide();
}

// ---------- playback state ----------
let lastNotifiedId = null;
ipcMain.on('aml:state', (_e, s) => {
  if (!s) return;
  const changed = s.id && s.id !== state.id;
  state = s;
  if (mini && !mini.isDestroyed()) mini.webContents.send('state', state);
  if (changed) {
    if (win) win.setTitle(s.title ? s.title + ' — ' + s.artist : 'Music');
    updateTray();
    if (s.playing) notify(s);
  } else if (tray) {
    updateTrayMenuThrottled();
  }
});
let lastMiniCmd = null;
ipcMain.on('aml:cmd', (_e, name, arg) => {
  lastMiniCmd = name;
  if (name === 'mini') return toggleMini();
  // Closing the MiniPlayer (✕, Esc) brings the full window back, like on macOS.
  if (name === 'expand' || name === 'closeMini') return showMain();
  cmd(name, arg);
});

async function notify(s) {
  if (!config.notifications || !Notification.isSupported() || s.id === lastNotifiedId) return;
  lastNotifiedId = s.id;
  if (win && win.isFocused()) return;
  let icon = ICON;
  if (s.artwork) {
    try { const r = await net.fetch(s.artwork.replace(/\d+x\d+/, '256x256')); icon = nativeImage.createFromBuffer(Buffer.from(await r.arrayBuffer())); } catch {}
  }
  new Notification({ title: s.title, body: [s.artist, s.album].filter(Boolean).join(' — '), icon, silent: true }).show();
}

// ---------- system tray ----------
function updateTray() {
  if (!tray) return;
  const label = state.title ? state.title + ' — ' + state.artist : 'Not Playing';
  tray.setToolTip(label);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label, enabled: false },
    { type: 'separator' },
    { label: state.playing ? 'Pause' : 'Play', click: () => cmd('toggle') },
    { label: 'Next', click: () => cmd('next') },
    { label: 'Previous', click: () => cmd('prev') },
    { type: 'separator' },
    { label: 'MiniPlayer', click: toggleMini },
    { label: 'Show Music', click: showMain },
    { type: 'separator' },
    { label: 'Quit Music', click: () => { quitting = true; app.quit(); } },
  ]));
}
let lastPlaying = null;
function updateTrayMenuThrottled() { if (state.playing !== lastPlaying) { lastPlaying = state.playing; updateTray(); } }

// ---------- macOS-style menus ----------
function buildMenu() {
  const shortcutsHelp = () => dialog.showMessageBox(win, {
    type: 'info', title: 'Keyboard Shortcuts', message: 'Keyboard Shortcuts',
    detail: [
      'Space\t\t\tPlay / Pause',
      'Ctrl + →  /  Ctrl + ←\tNext / Previous track',
      'Ctrl + ↑  /  Ctrl + ↓\tVolume up / down',
      'Ctrl + F\t\t\tSearch',
      'Ctrl + [  /  Ctrl + ]\tBack / Forward',
      'Ctrl + 1 … 7\t\tHome, New, Radio, Recently Added, Songs, Albums, Artists',
      'Ctrl + Shift + M\t\tMiniPlayer',
      'Ctrl + W\t\t\tClose window (music keeps playing)',
      'Ctrl + Q\t\t\tQuit',
    ].join('\n'),
  });
  const nav = (label, key, target) => ({ label, accelerator: 'CmdOrCtrl+' + key, click: () => cmd('go', target) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'MiniPlayer', accelerator: 'CmdOrCtrl+Shift+M', click: toggleMini },
      { type: 'separator' },
      { label: 'Close Window', accelerator: 'CmdOrCtrl+W', click: () => BrowserWindow.getFocusedWindow()?.close() },
      { label: 'Quit Music', accelerator: 'CmdOrCtrl+Q', click: () => { quitting = true; app.quit(); } },
    ] },
    { label: 'Edit', submenu: [
      { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
      { role: 'cut' }, { role: 'copy' }, { role: 'paste' },
      { role: 'selectAll' }, { type: 'separator' },
      { label: 'Search', accelerator: 'CmdOrCtrl+F', click: () => { showMain(); cmd('search'); } },
    ] },
    { label: 'Controls', submenu: [
      { label: 'Play / Pause', accelerator: 'Space', registerAccelerator: false, click: () => cmd('toggle') },
      { label: 'Next', accelerator: 'CmdOrCtrl+Right', click: () => cmd('next') },
      { label: 'Previous', accelerator: 'CmdOrCtrl+Left', click: () => cmd('prev') },
      { type: 'separator' },
      { label: 'Increase Volume', accelerator: 'CmdOrCtrl+Up', click: () => cmd('volume', 0.1) },
      { label: 'Decrease Volume', accelerator: 'CmdOrCtrl+Down', click: () => cmd('volume', -0.1) },
      { type: 'separator' },
      { label: 'Shuffle', click: () => cmd('shuffle') },
      { label: 'Repeat (Off / All / One)', click: () => cmd('repeat') },
    ] },
    { label: 'View', submenu: [
      { label: 'Back', accelerator: 'CmdOrCtrl+[', click: () => cmd('back') },
      { label: 'Forward', accelerator: 'CmdOrCtrl+]', click: () => cmd('forward') },
      { type: 'separator' },
      nav('Home', '1', 'home'), nav('New', '2', 'new'), nav('Radio', '3', 'radio'),
      nav('Recently Added', '4', 'library/recently-added'), nav('Songs', '5', 'library/songs'),
      nav('Albums', '6', 'library/albums'), nav('Artists', '7', 'library/artists'),
      { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
      { type: 'separator' },
      { role: 'togglefullscreen' },
      { role: 'reload' },
      { role: 'toggleDevTools' },
    ] },
    { label: 'Window', submenu: [
      { role: 'minimize' },
      { label: 'Music', accelerator: 'CmdOrCtrl+0', click: showMain },
      { type: 'separator' },
      { label: 'Track Notifications', type: 'checkbox', checked: config.notifications,
        click: (i) => { config.notifications = i.checked; saveConfig(); } },
    ] },
    { label: 'Help', submenu: [
      { label: 'Keyboard Shortcuts', accelerator: 'F1', click: shortcutsHelp },
      { label: 'Apple Music Support', click: () => shell.openExternal('https://support.apple.com/music') },
    ] },
  ]));
}

// ---------- startup ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Launching again (dock icon, launcher actions) reuses the running instance.
  app.on('second-instance', (_e, argv) => {
    if (argv.includes('--play-pause')) return cmd('toggle');
    if (argv.includes('--next')) return cmd('next');
    if (argv.includes('--previous')) return cmd('prev');
    if (argv.includes('--mini')) return toggleMini();
    showMain();
  });
  app.on('before-quit', () => { quitting = true; saveConfig(); });
  app.on('window-all-closed', () => {}); // stay alive until the user explicitly quits

  app.whenReady().then(async () => {
    nativeTheme.themeSource = 'system';
    session.defaultSession.setUserAgent(app.userAgentFallback, ACCEPT_LANGUAGES);
    if (components && components.whenReady) {
      try { await components.whenReady(); } catch (e) { console.error('Widevine unavailable:', e); }
      console.log('[aml] components:', JSON.stringify(components.status()));
    }
    buildMenu();
    createMainWindow();
    try { tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 22, height: 22 })); tray.on('click', showMain); updateTray(); } catch {}

    if (startMini) toggleMini();
    if (SELFTEST) runSelfTest();
  });
}

async function runSelfTest() {
  const out = process.env.AML_SELFTEST_DIR || app.getPath('temp');
  setTimeout(() => { console.error('[selftest] timed out'); app.exit(1); }, 60000);
  win.webContents.once('did-finish-load', async () => {
    await new Promise((r) => setTimeout(r, 8000));
    const eme = await win.webContents.executeJavaScript(
      "navigator.requestMediaKeySystemAccess('com.widevine.alpha',[{initDataTypes:['cenc'],audioCapabilities:[{contentType:'audio/mp4;codecs=\"mp4a.40.2\"'}]}]).then(()=>'ok',e=>'KO: '+e.message)");
    const info = await win.webContents.executeJavaScript("({ua:navigator.userAgent, langs:navigator.languages, chrome:Object.keys(window.chrome||{}), title:document.title, musickit: !!(window.MusicKit&&MusicKit.getInstance&&MusicKit.getInstance()), injected: !!window.__aml})");
    console.log('[selftest] widevine=' + eme + ' ' + JSON.stringify(info));
    const img = await win.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true });
    fs.writeFileSync(path.join(out, 'selftest-main.png'), img.toPNG());
    toggleMini();
    await new Promise((r) => setTimeout(r, 1500));
    // Simulate the pointer: hover the player, then click the "next" button.
    const wc = mini.webContents;
    const rect = JSON.parse(await wc.executeJavaScript("JSON.stringify(document.getElementById('next').getBoundingClientRect())"));
    const x = Math.round(rect.x + rect.width / 2), y = Math.round(rect.y + rect.height / 2);
    wc.sendInputEvent({ type: 'mouseMove', x, y });
    await new Promise((r) => setTimeout(r, 400));
    const shown = await wc.executeJavaScript("getComputedStyle(document.getElementById('overlay')).opacity");
    fs.writeFileSync(path.join(out, 'selftest-mini.png'), (await wc.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG());
    wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
    await new Promise((r) => setTimeout(r, 400));
    console.log('[selftest] mini overlay opacity=' + shown + ' click on next -> ' + lastMiniCmd);
    console.log('[selftest] screenshots written to ' + out);
    app.exit(0);
  });
}
