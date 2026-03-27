const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tabApi', {
  list: () => ipcRenderer.invoke('tabs:list'),
  create: (url) => ipcRenderer.invoke('tabs:create', url),
  switch: (id) => ipcRenderer.invoke('tabs:switch', id),
  close: (id) => ipcRenderer.invoke('tabs:close', id),
  navigate: (url) => ipcRenderer.invoke('tabs:navigate', url),
  onUpdated: (callback) => {
    ipcRenderer.on('tabs:updated', (_, tabs) => callback(tabs));
  },
});
