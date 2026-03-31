const path = require('path');
const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron');
const { pathToFileURL } = require('url');
const { TabManager } = require('../features/tab/tabManager');
const { loadSettings, saveSettings } = require('../infrastructure/appSettingsStore');

const CHROME_ROW_HEIGHT = 40;
const TAB_STRIP_HEIGHT = 36;
const UI_HEADER_HEIGHT = CHROME_ROW_HEIGHT + TAB_STRIP_HEIGHT;
const WINDOW_MARGIN = 40;

function createMenuTemplateParts(tabManager, win, onOpenSettings) {
  return {
    file: [
      {
        label: 'New Tab',
        accelerator: 'CmdOrCtrl+T',
        click: () => {
          tabManager.createTab();
          tabManager.emitUpdated();
        },
      },
      { type: 'separator' },
      {
        label: 'Exit',
        click: () => {
          app.quit();
        },
      },
    ],
    edit: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'selectAll' },
    ],
    view: [
      {
        label: 'Reload',
        accelerator: 'CmdOrCtrl+R',
        click: () => {
          tabManager.reloadActiveTab();
          tabManager.emitUpdated();
        },
      },
      {
        label: 'Force Reload',
        accelerator: 'CmdOrCtrl+Shift+R',
        click: () => {
          const active = tabManager.getActiveTab();
          if (active) {
            active.view.webContents.reloadIgnoringCache();
          }
        },
      },
      { type: 'separator' },
      { role: 'toggleDevTools' },
    ],
    window: [
      { role: 'minimize' },
      {
        label: 'Zoom',
        click: () => {
          if (win.isMaximized()) {
            win.unmaximize();
          } else {
            win.maximize();
          }
        },
      },
      { role: 'close' },
    ],
    help: [
      {
        label: 'About',
        click: () => {},
      },
    ],
  };
}

function buildApplicationMenu(tabManager, win, onOpenSettings) {
  const parts = createMenuTemplateParts(tabManager, win, onOpenSettings);
  return Menu.buildFromTemplate([
    { label: 'File', submenu: parts.file },
    { label: 'Edit', submenu: parts.edit },
    { label: 'View', submenu: parts.view },
    { label: 'Window', submenu: parts.window },
    {
      label: 'Settings',
      accelerator: 'CmdOrCtrl+,',
      click: () => {
        onOpenSettings();
      },
    },
    { label: 'Help', submenu: parts.help },
  ]);
}

function buildCategoryMenus(tabManager, win, onOpenSettings) {
  const parts = createMenuTemplateParts(tabManager, win, onOpenSettings);
  return {
    file: Menu.buildFromTemplate(parts.file),
    edit: Menu.buildFromTemplate(parts.edit),
    view: Menu.buildFromTemplate(parts.view),
    window: Menu.buildFromTemplate(parts.window),
    help: Menu.buildFromTemplate(parts.help),
  };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const startPagePath = path.join(__dirname, '../ui/start/start.html');
  const startPageUrl = pathToFileURL(startPagePath).href;

  const initialSettings = loadSettings();
  const tabManager = new TabManager(win, UI_HEADER_HEIGHT, startPageUrl, {
    tabStripRowHeight: TAB_STRIP_HEIGHT,
  });
  tabManager.setExtraTabStripSpacer(!!initialSettings.extraTabRowSpacer);

  let settingsWindow = null;
  function openSettingsWindow() {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.focus();
      return;
    }

    settingsWindow = new BrowserWindow({
      width: 520,
      height: 640,
      parent: win,
      modal: false,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'settingsPreload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    settingsWindow.once('ready-to-show', () => {
      settingsWindow.show();
    });

    settingsWindow.loadFile(path.join(__dirname, '../ui/settings/settings.html'));
    settingsWindow.on('closed', () => {
      settingsWindow = null;
    });
  }

  const applicationMenu = buildApplicationMenu(tabManager, win, openSettingsWindow);
  const categoryMenus = buildCategoryMenus(tabManager, win, openSettingsWindow);

  function broadcastSettings(settings) {
    BrowserWindow.getAllWindows().forEach((browserWindow) => {
      if (!browserWindow.isDestroyed()) {
        browserWindow.webContents.send('settings:changed', settings);
      }
    });
  }

  ipcMain.handle('settings:get', () => loadSettings());

  ipcMain.handle('settings:set', (_, patch) => {
    const next = saveSettings(patch);
    tabManager.setExtraTabStripSpacer(!!next.extraTabRowSpacer);
    broadcastSettings(next);
    return next;
  });

  ipcMain.handle('settings:openWindow', () => {
    openSettingsWindow();
  });

  ipcMain.handle('menu:popupCategory', (event, menuId, anchor) => {
    const menu = categoryMenus[menuId];
    if (!menu || !anchor) {
      return;
    }
    menu.popup({
      window: win,
      x: Math.round(anchor.x),
      y: Math.round(anchor.y),
    });
  });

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
  ipcMain.handle('tabs:create', (_, url, options) => {
    tabManager.createTab(url, options || {});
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
  ipcMain.handle('tabs:closeUpperDeleteLastLower', (_, parentId) => {
    const ok = tabManager.closeUpperDeleteLastLower(parentId);
    tabManager.emitUpdated();
    return { ok, tabs: tabManager.getTabSummaries() };
  });
  ipcMain.handle('tabs:reorder', (_, fromId, toId) => {
    tabManager.reorderTabs(fromId, toId);
    tabManager.emitUpdated();
    return tabManager.getTabSummaries();
  });
  ipcMain.handle('tabs:reorderLowerToFirstInGroup', (_, parentId, fromId) => {
    tabManager.reorderLowerToFirstInGroup(parentId, fromId);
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

  ipcMain.handle('menu:popup', (event, anchor) => {
    if (!anchor) {
      return;
    }
    applicationMenu.popup({
      window: win,
      x: Math.round(anchor.x),
      y: Math.round(anchor.y),
    });
  });

  ipcMain.handle('window:minimize', () => {
    win.minimize();
  });

  ipcMain.handle('window:maximize-toggle', () => {
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });

  ipcMain.handle('window:close', () => {
    win.close();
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
