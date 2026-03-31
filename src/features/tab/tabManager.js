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
      newTabUrlMode: options.newTabUrlMode || 'dashboard',
      customNewTabUrl: options.customNewTabUrl || '',
    };
    this.tabs = [];
    this.activeTabId = null;
    this.lastId = 0;
    this.dashboardTabId = null;
    /** 上段タブ id → そのグループで最後に選んだタブ id（自分 or 下段子） */
    this.lastSelectedInGroup = new Map();
  }

  setExtraTabStripSpacer(enabled) {
    this.extraTabStripSpacerPx = enabled ? this.tabStripRowHeight : 0;
    this.resizeActiveView();
  }

  recordLastSelectedInGroup(tabId) {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) {
      return;
    }
    const parentKey = tab.lowerStripOnly ? tab.lowerGroupParentId : tab.id;
    if (parentKey == null) {
      return;
    }
    this.lastSelectedInGroup.set(parentKey, tabId);
  }

  resolveLastSelectedTabIdForUpper(upperId) {
    const upper = this.tabs.find((t) => t.id === upperId && !t.lowerStripOnly);
    if (!upper) {
      return upperId;
    }
    const stored = this.lastSelectedInGroup.get(upperId);
    if (stored == null) {
      return upperId;
    }
    const t = this.tabs.find((x) => x.id === stored);
    if (!t) {
      return upperId;
    }
    if (!t.lowerStripOnly && t.id === upperId) {
      return stored;
    }
    if (t.lowerStripOnly && t.lowerGroupParentId === upperId) {
      return stored;
    }
    return upperId;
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
    const {
      isDashboard = false,
      insertIndex = null,
      lowerStripOnly = false,
      lowerGroupParentId = null,
    } = options;
    const id = ++this.lastId;
    const isLowerOnly = !!lowerStripOnly && !isDashboard;
    if (isLowerOnly) {
      const parent = this.tabs.find((t) => t.id === lowerGroupParentId);
      if (!parent || parent.lowerStripOnly) {
        return null;
      }
    }

    const view = new BrowserView();
    const tab = {
      id,
      title: isDashboard ? 'Dashboard' : 'New Tab',
      url,
      view,
      isDashboard,
      lowerStripOnly: isLowerOnly,
      lowerGroupParentId: isLowerOnly && lowerGroupParentId != null ? lowerGroupParentId : null,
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
    this.recordLastSelectedInGroup(id);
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

    const tab = this.tabs[index];

    const childrenOrdered = this.tabs
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.lowerStripOnly && t.lowerGroupParentId === id)
      .sort((a, b) => a.i - b.i)
      .map(({ t }) => t);

    if (!tab.lowerStripOnly && childrenOrdered.length > 0) {
      const savedLast = this.lastSelectedInGroup.get(id);
      let promoted = childrenOrdered[0];
      if (savedLast != null) {
        const match = childrenOrdered.find((c) => c.id === savedLast);
        if (match) {
          promoted = match;
        }
      }
      promoted.lowerStripOnly = false;
      promoted.lowerGroupParentId = null;
      for (const child of childrenOrdered) {
        if (child.id !== promoted.id) {
          child.lowerGroupParentId = promoted.id;
        }
      }

      const parentIndex = index;
      this.tabs.splice(parentIndex, 1);
      this.detachView(tab.view);
      tab.view.webContents.destroy();

      this.lastSelectedInGroup.delete(id);
      const newDefault =
        savedLast && childrenOrdered.some((c) => c.id === savedLast) ? savedLast : promoted.id;

      if (this.activeTabId === id) {
        this.switchTab(promoted.id);
      }
      this.lastSelectedInGroup.set(promoted.id, newDefault);

      return true;
    }

    const [removedTab] = this.tabs.splice(index, 1);
    this.detachView(removedTab.view);
    removedTab.view.webContents.destroy();

    if (removedTab.lowerStripOnly) {
      const p = removedTab.lowerGroupParentId;
      if (p != null && this.lastSelectedInGroup.get(p) === id) {
        const siblings = this.tabs.filter(
          (t) => t.lowerStripOnly && t.lowerGroupParentId === p,
        );
        const fallback = siblings[0]?.id ?? p;
        this.lastSelectedInGroup.set(p, fallback);
      }
    } else {
      this.lastSelectedInGroup.delete(id);
    }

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

  /**
   * 非アクティブな上段タブの ×: 親は閉じず、グループ内で最後に選んでいた下段を1件削除する。
   * 削除位置の直後にあった下段の title を親上段 tab.title に反映する（表示用）。
   */
  closeUpperDeleteLastLower(parentId) {
    if (parentId === this.dashboardTabId) {
      return false;
    }
    const parentTab = this.tabs.find((t) => t.id === parentId && !t.lowerStripOnly);
    if (!parentTab) {
      return false;
    }

    const childrenOrdered = this.tabs
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.lowerStripOnly && t.lowerGroupParentId === parentId)
      .sort((a, b) => a.i - b.i)
      .map(({ t }) => t);

    if (childrenOrdered.length === 0) {
      return false;
    }

    const stored = this.lastSelectedInGroup.get(parentId);
    let deleteTargetId = null;
    if (stored != null) {
      const asLower = childrenOrdered.find((c) => c.id === stored);
      if (asLower) {
        deleteTargetId = stored;
      }
    }
    if (deleteTargetId == null) {
      deleteTargetId = childrenOrdered[0].id;
    }

    const dIdx = childrenOrdered.findIndex((c) => c.id === deleteTargetId);
    const nextInOrder =
      dIdx >= 0 && dIdx + 1 < childrenOrdered.length ? childrenOrdered[dIdx + 1] : null;
    const nextTitleForParent = nextInOrder ? nextInOrder.title : null;

    const ok = this.closeTab(deleteTargetId);
    if (!ok) {
      return false;
    }

    const parentAfter = this.tabs.find((t) => t.id === parentId && !t.lowerStripOnly);
    if (parentAfter && nextTitleForParent != null) {
      parentAfter.title = nextTitleForParent;
    }

    return true;
  }

  /**
   * 横方向の並べ替えのみ。
   * - 上段同士（ダッシュボード以外）
   * - 同一親の下段同士
   */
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

    const fromTab = this.tabs[fromIndex];
    const toTab = this.tabs[toIndex];

    const bothUpper = !fromTab.lowerStripOnly && !toTab.lowerStripOnly;
    const bothLowerSameParent =
      fromTab.lowerStripOnly &&
      toTab.lowerStripOnly &&
      fromTab.lowerGroupParentId != null &&
      fromTab.lowerGroupParentId === toTab.lowerGroupParentId;

    if (!bothUpper && !bothLowerSameParent) {
      return false;
    }

    const [moved] = this.tabs.splice(fromIndex, 1);
    let insertIndex = toIndex;
    if (fromIndex < toIndex) {
      insertIndex = toIndex - 1;
    }
    this.tabs.splice(insertIndex, 0, moved);
    return true;
  }

  /**
   * 同一親の下段タブを、配列上で親の直後（グループ内先頭）へ移す。
   */
  reorderLowerToFirstInGroup(parentId, fromId) {
    if (fromId === this.dashboardTabId || parentId === this.dashboardTabId) {
      return false;
    }
    if (fromId === parentId) {
      return false;
    }
    const parentTab = this.tabs.find((t) => t.id === parentId && !t.lowerStripOnly);
    const fromTab = this.tabs.find((t) => t.id === fromId);
    if (!parentTab || !fromTab || !fromTab.lowerStripOnly || fromTab.lowerGroupParentId !== parentId) {
      return false;
    }
    const fromIndex = this.tabs.findIndex((t) => t.id === fromId);
    if (fromIndex < 0) {
      return false;
    }
    const [moved] = this.tabs.splice(fromIndex, 1);
    const parentIndex = this.tabs.findIndex((t) => t.id === parentId);
    if (parentIndex < 0) {
      this.tabs.splice(fromIndex, 0, moved);
      return false;
    }
    this.tabs.splice(parentIndex + 1, 0, moved);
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
      lowerStripOnly: !!tab.lowerStripOnly,
      lowerGroupParentId: tab.lowerGroupParentId ?? null,
      lastSelectedTabIdInGroup: tab.lowerStripOnly
        ? null
        : this.resolveLastSelectedTabIdForUpper(tab.id),
    }));
  }

  resizeActiveView() {
    const activeTab = this.getActiveTab();
    if (!activeTab) {
      return;
    }

    const [width, height] = this.window.getContentSize();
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
