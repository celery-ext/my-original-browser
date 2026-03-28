const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tabApi', {
  list: () => ipcRenderer.invoke('tabs:list'),
  create: (url) => ipcRenderer.invoke('tabs:create', url),
  switch: (id) => ipcRenderer.invoke('tabs:switch', id),
  close: (id) => ipcRenderer.invoke('tabs:close', id),
  reorder: (fromId, toId) => ipcRenderer.invoke('tabs:reorder', fromId, toId),
  navigate: (url) => ipcRenderer.invoke('tabs:navigate', url),
  back: () => ipcRenderer.invoke('tabs:back'),
  forward: () => ipcRenderer.invoke('tabs:forward'),
  reload: () => ipcRenderer.invoke('tabs:reload'),
  onUpdated: (callback) => {
    ipcRenderer.on('tabs:updated', (_, tabs) => callback(tabs));
  },
});

contextBridge.exposeInMainWorld('chromeApi', {
  showMenu: (anchor) => ipcRenderer.invoke('menu:popup', anchor),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximizeToggle: () => ipcRenderer.invoke('window:maximize-toggle'),
  close: () => ipcRenderer.invoke('window:close'),
});
