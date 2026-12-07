'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aml', {
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  cmd: (name, arg) => ipcRenderer.send('aml:cmd', name, arg),
});
