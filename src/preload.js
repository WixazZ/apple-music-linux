'use strict';
// Bridge between the script injected into the page (main world) and the main process.
const { ipcRenderer } = require('electron');
window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data || e.data.__aml !== 'state') return;
  ipcRenderer.send('aml:state', e.data.payload);
});
