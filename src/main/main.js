const path = require('path');
const { app, BrowserWindow, ipcMain, screen } = require('electron');
const { pathToFileURL } = require('url');
const { TabManager } = require('../features/tab/tabManager');

const UI_HEADER_HEIGHT = 88;
const WINDOW_MARGIN = 40;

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

  const startPagePath = path.join(__dirname, '../ui/start/start.html');
  const startPageUrl = pathToFileURL(startPagePath).href;

  const tabManager = new TabManager(win, UI_HEADER_HEIGHT, startPageUrl);

  function clampWindowSizeToWorkArea() {
    if (win.isMaximized() || win.isFullScreen()) {
      return;
    }

    const bounds = win.getBounds();
    const display = screen.getDisplayNearestPoint(bounds);
    const workArea = display.workArea;

    const maxWidth = Math.max(320, workArea.width - WINDOW_MARGIN * 2);
    const maxHeight = Math.max(240, workArea.height - WINDOW_MARGIN * 2);

    const nextWidth = Math.min(bounds.width, maxWidth);
    const nextHeight = Math.min(bounds.height, maxHeight);

    if (nextWidth !== bounds.width || nextHeight !== bounds.height) {
      // Centering will be applied right after size change.
      win.setSize(nextWidth, nextHeight);
    }
  }

  function recenterWindow() {
    if (win.isMaximized() || win.isFullScreen()) {
      return;
    }

    const bounds = win.getBounds();
    const display = screen.getDisplayNearestPoint(bounds);
    const workArea = display.workArea;

    const targetX = workArea.x + Math.round((workArea.width - bounds.width) / 2);
    const targetY = workArea.y + Math.round((workArea.height - bounds.height) / 2);

    win.setPosition(targetX, targetY);
  }

  let recenterTimer = null;
  function scheduleRecenter() {
    // Avoid jitter while the window is being resized.
    if (recenterTimer) {
      return;
    }
    recenterTimer = setTimeout(() => {
      recenterTimer = null;
      clampWindowSizeToWorkArea();
      recenterWindow();
      tabManager.resizeActiveView();
    }, 60);
  }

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
  ipcMain.handle('tabs:reorder', (_, fromId, toId) => {
    tabManager.reorderTabs(fromId, toId);
    tabManager.emitUpdated();
    return tabManager.getTabSummaries();
  });
  ipcMain.handle('tabs:navigate', (_, url) => {
    tabManager.navigateActiveTab(url);
    return tabManager.getTabSummaries();
  });

  ipcMain.handle('tabs:back', () => {
    tabManager.goBack();
    return tabManager.getTabSummaries();
  });

  ipcMain.handle('tabs:forward', () => {
    tabManager.goForward();
    return tabManager.getTabSummaries();
  });

  ipcMain.handle('tabs:reload', () => {
    tabManager.reloadActiveTab();
    return tabManager.getTabSummaries();
  });

  win.on('resize', () => {
    tabManager.resizeActiveView();
    scheduleRecenter();
  });

  win.loadFile(path.join(__dirname, '../ui/index.html'));
  tabManager.createDashboardTab();
  tabManager.emitUpdated();

  win.once('show', () => {
    clampWindowSizeToWorkArea();
    recenterWindow();
    tabManager.resizeActiveView();
  });

  screen.on('display-metrics-changed', () => {
    // Keep the window usable when the monitor configuration changes.
    scheduleRecenter();
  });
}

app.whenReady().then(createWindow);
