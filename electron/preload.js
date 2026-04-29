// Preload script for Breach Point Electron app
// Exposes minimal API to the renderer via contextBridge
const { contextBridge } = require('electron');
const { ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  onMenuAction: (callback) => {
    ipcRenderer.on('menu-action', (event, ...args) => callback(...args));
  },
  onLangChange: (callback) => {
    ipcRenderer.on('lang-change', (event, lang) => callback(lang));
  },
  onServerInfo: (callback) => {
    ipcRenderer.on('server-info', (event, info) => callback(info));
  },
  getServerInfo: () => ipcRenderer.invoke('get-server-info'),
  quit: () => ipcRenderer.invoke('quit-app'),
});
