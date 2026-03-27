const path = require('path');
const { app, BrowserWindow, ipcMain } = require('electron');
const { TabManager } = require('../features/tab/tabManager');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const tabManager = new TabManager(win, 52);

  ipcMain.handle('tabs:list', () => tabManager.getTabSummaries());
  ipcMain.handle('tabs:create', (_, url) => {
    tabManager.createTab(url);
    tabManager.emitUpdated();
    return tabManager.getTabSummaries();
  });
  ipcMain.handle('tabs:switch', (_, id) => {
    tabManager.switchTab(id);
    tabManager.emitUpdated();
    return tabManager.getTabSummaries();
  });
  ipcMain.handle('tabs:close', (_, id) => {
    tabManager.closeTab(id);
    tabManager.emitUpdated();
    return tabManager.getTabSummaries();
  });
  ipcMain.handle('tabs:navigate', (_, url) => {
    tabManager.navigateActiveTab(url);
    return tabManager.getTabSummaries();
  });

  win.on('resize', () => {
    tabManager.resizeActiveView();
  });

  win.loadFile(path.join(__dirname, '../ui/index.html'));
  tabManager.createTab();
  tabManager.emitUpdated();
}

app.whenReady().then(createWindow);
