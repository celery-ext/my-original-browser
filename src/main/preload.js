const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tabApi', {
  list: () => ipcRenderer.invoke('tabs:list'),
  create: (url, options) => ipcRenderer.invoke('tabs:create', url, options ?? {}),
  switch: (id) => ipcRenderer.invoke('tabs:switch', id),
  close: (id) => ipcRenderer.invoke('tabs:close', id),
  closeUpperDeleteLastLower: (parentId) =>
    ipcRenderer.invoke('tabs:closeUpperDeleteLastLower', parentId),
  reorder: (fromId, toId) => ipcRenderer.invoke('tabs:reorder', fromId, toId),
  reorderLowerToFirstInGroup: (parentId, fromId) =>
    ipcRenderer.invoke('tabs:reorderLowerToFirstInGroup', parentId, fromId),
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
  showMenuCategory: (menuId, anchor) =>
    ipcRenderer.invoke('menu:popupCategory', menuId, anchor),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximizeToggle: () => ipcRenderer.invoke('window:maximize-toggle'),
  close: () => ipcRenderer.invoke('window:close'),
});

contextBridge.exposeInMainWorld('settingsApi', {
  get: () => ipcRenderer.invoke('settings:get'),
  set: (partial) => ipcRenderer.invoke('settings:set', partial),
  openWindow: () => ipcRenderer.invoke('settings:openWindow'),
  onChanged: (callback) => {
    ipcRenderer.on('settings:changed', (_, settings) => callback(settings));
  },
});
