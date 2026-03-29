const { BrowserView } = require('electron');

class TabManager {
  constructor(window, tabBarHeight = 52, startPageUrl, options = {}) {
    this.window = window;
    this.tabBarHeight = tabBarHeight;
    this.startPageUrl = startPageUrl;
    this.tabStripRowHeight = options.tabStripRowHeight ?? 36;
    /** タブ行の高さ分、BrowserView の上端を下げる（全タブ共通） */
    this.extraTabStripSpacerPx = 0;
    this.settings = {
      // Future settings can replace this with another strategy.
      newTabUrlMode: options.newTabUrlMode || 'dashboard',
      customNewTabUrl: options.customNewTabUrl || '',
    };
    this.tabs = [];
    this.activeTabId = null;
    this.lastId = 0;
    this.dashboardTabId = null;
  }

  setExtraTabStripSpacer(enabled) {
    this.extraTabStripSpacerPx = enabled ? this.tabStripRowHeight : 0;
    this.resizeActiveView();
  }

  createDashboardTab() {
    if (this.dashboardTabId) {
      return this.tabs.find((tab) => tab.id === this.dashboardTabId) || null;
    }

    const tab = this.createTab(this.startPageUrl, { isDashboard: true, insertIndex: 0 });
    this.dashboardTabId = tab.id;
    return tab;
  }

  createTab(url = this.resolveNewTabUrl(), options = {}) {
    const { isDashboard = false, insertIndex = null } = options;
    const id = ++this.lastId;
    const view = new BrowserView();
    const tab = {
      id,
      title: isDashboard ? 'Dashbord' : 'New Tab',
      url,
      view,
      isDashboard,
    };

    if (typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= this.tabs.length) {
      this.tabs.splice(insertIndex, 0, tab);
    } else {
      this.tabs.push(tab);
    }

    this.attachPageEvents(tab);
    view.webContents.loadURL(url);
    this.switchTab(id);
    return tab;
  }

  updateSettings(nextSettings = {}) {
    this.settings = {
      ...this.settings,
      ...nextSettings,
    };
  }

  resolveNewTabUrl() {
    if (this.settings.newTabUrlMode === 'custom' && this.settings.customNewTabUrl) {
      return this.settings.customNewTabUrl;
    }
    // Default behavior: open dashboard on new tab.
    return this.startPageUrl;
  }

  switchTab(id) {
    const targetTab = this.tabs.find((tab) => tab.id === id);
    if (!targetTab) {
      return false;
    }

    const currentTab = this.getActiveTab();
    if (currentTab && currentTab.id !== targetTab.id) {
      this.detachView(currentTab.view);
    }

    this.window.addBrowserView(targetTab.view);
    this.activeTabId = id;
    this.resizeActiveView();
    return true;
  }

  closeTab(id) {
    if (id === this.dashboardTabId) {
      return false;
    }

    const index = this.tabs.findIndex((tab) => tab.id === id);
    if (index < 0) {
      return false;
    }

    const [removedTab] = this.tabs.splice(index, 1);
    this.detachView(removedTab.view);
    removedTab.view.webContents.destroy();

    if (this.activeTabId === id) {
      if (this.tabs.length === 0) {
        this.activeTabId = null;
      } else {
        const nextTab = this.tabs[Math.max(0, index - 1)];
        this.switchTab(nextTab.id);
      }
    }

    return true;
  }

  reorderTabs(fromId, toId) {
    if (fromId === this.dashboardTabId || toId === this.dashboardTabId) {
      return false;
    }

    if (fromId === toId) {
      return false;
    }

    const fromIndex = this.tabs.findIndex((tab) => tab.id === fromId);
    const toIndex = this.tabs.findIndex((tab) => tab.id === toId);
    if (fromIndex < 0 || toIndex < 0) {
      return false;
    }

    const [moved] = this.tabs.splice(fromIndex, 1);
    this.tabs.splice(toIndex, 0, moved);
    return true;
  }

  navigateActiveTab(url) {
    const activeTab = this.getActiveTab();
    if (!activeTab || !url) {
      return false;
    }

    if (activeTab.id === this.dashboardTabId) {
      const dashboardIndex = this.tabs.findIndex((tab) => tab.id === this.dashboardTabId);
      this.createTab(url, { insertIndex: Math.max(0, dashboardIndex + 1) });
      return true;
    }

    activeTab.view.webContents.loadURL(url);
    return true;
  }

  goBack() {
    const activeTab = this.getActiveTab();
    if (!activeTab) {
      return false;
    }

    const history = activeTab.view.webContents.navigationHistory;
    if (!history || !history.canGoBack()) {
      return false;
    }

    history.goBack();
    return true;
  }

  goForward() {
    const activeTab = this.getActiveTab();
    if (!activeTab) {
      return false;
    }

    const history = activeTab.view.webContents.navigationHistory;
    if (!history || !history.canGoForward()) {
      return false;
    }

    history.goForward();
    return true;
  }

  reloadActiveTab() {
    const activeTab = this.getActiveTab();
    if (!activeTab) {
      return false;
    }
    activeTab.view.webContents.reload();
    return true;
  }

  getActiveTab() {
    return this.tabs.find((tab) => tab.id === this.activeTabId) || null;
  }

  getTabSummaries() {
    return this.tabs.map((tab) => ({
      id: tab.id,
      title: tab.title,
      url: tab.url,
      isActive: tab.id === this.activeTabId,
      isDashboard: tab.id === this.dashboardTabId,
    }));
  }

  resizeActiveView() {
    const activeTab = this.getActiveTab();
    if (!activeTab) {
      return;
    }

    const [width, height] = this.window.getContentSize();
    // dashboardTabId は createDashboardTab の末尾でしか入らないため、初回 switchTab 時は id 比較だと未設定になる。tab.isDashboard を使う。
    const isDashboard = activeTab.isDashboard === true;
    const extraBelowTabs = isDashboard ? 0 : this.extraTabStripSpacerPx;
    const top = this.tabBarHeight + extraBelowTabs;
    activeTab.view.setBounds({
      x: 0,
      y: top,
      width,
      height: Math.max(0, height - top),
    });
  }

  attachPageEvents(tab) {
    tab.view.webContents.on('page-title-updated', (_, title) => {
      tab.title = title || 'New Tab';
      this.emitUpdated();
    });

    tab.view.webContents.on('did-navigate', (_, url) => {
      tab.url = url;
      this.emitUpdated();
    });

    tab.view.webContents.on('did-navigate-in-page', (_, url) => {
      tab.url = url;
      this.emitUpdated();
    });
  }

  detachView(view) {
    try {
      this.window.removeBrowserView(view);
    } catch {
      // View may already be detached.
    }
  }

  emitUpdated() {
    this.window.webContents.send('tabs:updated', this.getTabSummaries());
  }
}

module.exports = { TabManager };
