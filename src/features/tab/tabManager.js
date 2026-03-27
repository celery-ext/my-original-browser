const { BrowserView } = require('electron');

class TabManager {
  constructor(window, tabBarHeight = 52, startPageUrl) {
    this.window = window;
    this.tabBarHeight = tabBarHeight;
    this.startPageUrl = startPageUrl;
    this.tabs = [];
    this.activeTabId = null;
    this.lastId = 0;
  }

  createTab(url = this.startPageUrl) {
    const id = ++this.lastId;
    const view = new BrowserView();
    const tab = {
      id,
      title: url === this.startPageUrl ? 'Start' : 'New Tab',
      url,
      view,
    };

    this.tabs.push(tab);
    this.attachPageEvents(tab);
    view.webContents.loadURL(url);
    this.switchTab(id);
    return tab;
  }

  switchTab(id) {
    const targetTab = this.tabs.find((tab) => tab.id === id);
    if (!targetTab) {
      return false;
    }

    this.window.setBrowserView(targetTab.view);
    this.activeTabId = id;
    this.resizeActiveView();
    return true;
  }

  closeTab(id) {
    const index = this.tabs.findIndex((tab) => tab.id === id);
    if (index < 0) {
      return false;
    }

    const [removedTab] = this.tabs.splice(index, 1);
    removedTab.view.webContents.destroy();

    if (this.activeTabId === id) {
      if (this.tabs.length === 0) {
        this.activeTabId = null;
        this.window.setBrowserView(null);
      } else {
        const nextTab = this.tabs[Math.max(0, index - 1)];
        this.switchTab(nextTab.id);
      }
    }

    return true;
  }

  reorderTabs(fromId, toId) {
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

    activeTab.view.webContents.loadURL(url);
    return true;
  }

  goBack() {
    const activeTab = this.getActiveTab();
    if (!activeTab || !activeTab.view.webContents.canGoBack()) {
      return false;
    }
    activeTab.view.webContents.goBack();
    return true;
  }

  goForward() {
    const activeTab = this.getActiveTab();
    if (!activeTab || !activeTab.view.webContents.canGoForward()) {
      return false;
    }
    activeTab.view.webContents.goForward();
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
    }));
  }

  resizeActiveView() {
    const activeTab = this.getActiveTab();
    if (!activeTab) {
      return;
    }

    const [width, height] = this.window.getContentSize();
    activeTab.view.setBounds({
      x: 0,
      y: this.tabBarHeight,
      width,
      height: Math.max(0, height - this.tabBarHeight),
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

  emitUpdated() {
    this.window.webContents.send('tabs:updated', this.getTabSummaries());
  }
}

module.exports = { TabManager };
