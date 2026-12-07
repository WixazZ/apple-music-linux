'use strict';
const { ipcRenderer, contextBridge } = require('electron');

// Electron exposes an empty window.chrome object, a well-known embedded-browser fingerprint that
// makes Apple's sign-in reject the login ("account locked"). Restore the members Chromium provides.
// This runs synchronously in the page's world, before any page script.
// Electron also reports a malformed language list (e.g. ["fr", "fr-FR", "fr-FR"]); expose the same
// list as the Accept-Language header instead, like a regular browser.
const langArg = process.argv.find((a) => a.startsWith('--aml-langs='));
const langs = langArg ? langArg.slice('--aml-langs='.length).split(',').filter(Boolean) : null;

try {
  contextBridge.executeInMainWorld({
    args: [langs],
    func: (langs) => {
      if (langs && langs.length) {
        const frozen = Object.freeze(langs.slice());
        Object.defineProperty(Navigator.prototype, 'languages', { get: () => frozen, configurable: true, enumerable: true });
        Object.defineProperty(Navigator.prototype, 'language', { get: () => frozen[0], configurable: true, enumerable: true });
      }
      const c = window.chrome || (window.chrome = {});
      if (!c.app) {
        c.app = {
          isInstalled: false,
          InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
          RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' },
          getDetails() { return null; },
          getIsInstalled() { return false; },
          runningState() { return 'cannot_run'; },
        };
      }
      if (!c.csi) {
        c.csi = function csi() {
          const t = performance.timing;
          return { startE: t.navigationStart, onloadT: t.loadEventEnd || Date.now(), pageT: performance.now(), tran: 15 };
        };
      }
      if (!c.loadTimes) {
        c.loadTimes = function loadTimes() {
          const t = performance.timing, s = (x) => x / 1000;
          return {
            requestTime: s(t.navigationStart), startLoadTime: s(t.navigationStart), commitLoadTime: s(t.responseStart),
            finishDocumentLoadTime: s(t.domContentLoadedEventEnd), finishLoadTime: s(t.loadEventEnd),
            firstPaintTime: s(t.domContentLoadedEventEnd), firstPaintAfterLoadTime: 0, navigationType: 'Other',
            wasFetchedViaSpdy: true, wasNpnNegotiated: true, npnNegotiatedProtocol: 'h2',
            wasAlternateProtocolAvailable: false, connectionInfo: 'h2',
          };
        };
      }
    },
  });
} catch (e) { /* older Electron: nothing to patch */ }

// Bridge between the script injected into the page (main world) and the main process.
if (window === window.top) {
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data) return;
    if (e.data.__aml === 'state') ipcRenderer.send('aml:state', e.data.payload);
    else if (e.data.__aml === 'cmd' && e.data.payload && e.data.payload.name === 'mini') ipcRenderer.send('aml:cmd', 'mini');
  });
}
