const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsApi', {
  get: () => ipcRenderer.invoke('settings:get'),
  set: (partial) => ipcRenderer.invoke('settings:set', partial),
  openWindow: () => ipcRenderer.invoke('settings:openWindow'),
  onChanged: (callback) => {
    ipcRenderer.on('settings:changed', (_, settings) => callback(settings));
  },
});
