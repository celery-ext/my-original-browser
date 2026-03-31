const tabListElement = document.getElementById('tabList');
const tabListMirrorElement = document.getElementById('tabListMirror');
const backButtonElement = document.getElementById('backButton');
const forwardButtonElement = document.getElementById('forwardButton');
const reloadButtonElement = document.getElementById('reloadButton');
const addressFormElement = document.getElementById('addressForm');
const addressInputElement = document.getElementById('addressInput');
const minimizeButtonElement = document.getElementById('minimizeButton');
const maximizeButtonElement = document.getElementById('maximizeButton');
const closeButtonElement = document.getElementById('closeButton');
const appIconButtonElement = document.getElementById('appIconButton');
const chromeRootElement = document.getElementById('chromeRoot');
const extraTabRowSpacerInput = document.getElementById('extraTabRowSpacer');

let tabsState = [];
let draggingTabId = null;
/** 'upper' | 'lower' | null — 上段ドラッグと下段ドラッグを混在させない */
let draggingStripKind = null;
/** 下段左「親の複製」からのドラッグ（id は親＝上段タブ。並べ替えは先頭の下段子を代表する） */
let draggingLowerMirrorSlot = false;

function getActiveTab() {
  return tabsState.find((tab) => tab.isActive) || null;
}

/** 下段タブ列の「親」となる上段タブ id */
function getUpperContextTabId() {
  const active = getActiveTab();
  if (!active) {
    return null;
  }
  if (active.lowerStripOnly) {
    return active.lowerGroupParentId;
  }
  return active.id;
}

function isUpperTabHighlighted(tab) {
  const active = getActiveTab();
  if (!active) {
    return false;
  }
  if (active.lowerStripOnly) {
    return tab.id === active.lowerGroupParentId;
  }
  return tab.id === active.id;
}

function shortenTitle(value) {
  if (!value) {
    return 'New Tab';
  }
  return value;
}

/**
 * 上段タブ or 下段左（親の複製）クリック時の切り先。
 * lastSelected が「いまアクティブな下段」と同じだと switch が no-op になるので、そのときは親ページへ切り替える。
 */
function resolveSwitchTargetForParentStrip(parentTab) {
  const preferred = parentTab.lastSelectedTabIdInGroup ?? parentTab.id;
  const active = getActiveTab();
  if (
    active &&
    active.lowerStripOnly &&
    active.lowerGroupParentId === parentTab.id &&
    preferred === active.id
  ) {
    return parentTab.id;
  }
  return preferred;
}

function formatStripOrderLabel(orderIndex, label) {
  if (orderIndex == null) {
    return label;
  }
  return `${orderIndex}. ${label}`;
}

function readDraggedTabIdFromDataTransfer(event) {
  const raw = event.dataTransfer?.getData('text/plain');
  if (!raw) {
    return null;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** 同一親の下段タブのうち、tabs 配列順で最初の 1 つ（左端スロットの実体） */
function findFirstLowerSiblingId(parentId) {
  const t = tabsState.find(
    (x) => x.lowerStripOnly && x.lowerGroupParentId === parentId,
  );
  return t ? t.id : null;
}

/**
 * 上段タブのラベル専用（下段のボタンでは使わない。各タブは tab.title を表示する）
 * - そのグループの下段がアクティブならその子のタイトル
 * - 自分自身が上段でアクティブならそのタイトル（ライブ）
 * - それ以外はグループ内で最後に選んだタブのタイトル
 */
function getUpperTabTitleForDisplay(tab) {
  const active = getActiveTab();
  if (active?.lowerStripOnly && active.lowerGroupParentId === tab.id) {
    return shortenTitle(active.title);
  }
  if (active && !active.lowerStripOnly && active.id === tab.id) {
    return shortenTitle(active.title);
  }
  const lastId = tab.lastSelectedTabIdInGroup ?? tab.id;
  const lastTab = tabsState.find((t) => t.id === lastId);
  if (lastTab) {
    return shortenTitle(lastTab.title);
  }
  return shortenTitle(tab.title);
}

function createTabItemButton(tab, strip, stripOrderIndex = null) {
  const isUpperStrip = strip === 'upper';
  const isLowerLeftStrip = strip === 'lowerLeft';
  const active = getActiveTab();
  let showActive = false;
  if (isUpperStrip) {
    showActive = isUpperTabHighlighted(tab);
  } else if (isLowerLeftStrip) {
    showActive =
      !!active && !active.lowerStripOnly && isUpperTabHighlighted(tab);
  } else {
    showActive = !!active && active.id === tab.id;
  }

  // button の入れ子は HTML 上無効で、DnD が不安定になるため外側は div + role
  const tabButton = document.createElement('div');
  tabButton.className = `tab-item${showActive ? ' is-active' : ''}`;
  if (isLowerLeftStrip) {
    tabButton.classList.add('tab-item-context-upper');
  }
  tabButton.setAttribute('role', 'button');
  tabButton.tabIndex = 0;
  const canDragReorder =
    (isUpperStrip && !tab.isDashboard) ||
    strip === 'lower' ||
    (isLowerLeftStrip && !tab.isDashboard);
  tabButton.draggable = canDragReorder;
  tabButton.dataset.tabId = String(tab.id);
  const titleElement = document.createElement('span');
  titleElement.className = 'tab-title';
  // 上段だけ「選択中の下段の名前」など表示用ルール。下段は常に各タブ自身の title（混線しない）
  const labelText = isUpperStrip ? getUpperTabTitleForDisplay(tab) : shortenTitle(tab.title);
  const numbered = formatStripOrderLabel(stripOrderIndex, labelText);
  titleElement.textContent = numbered;
  tabButton.title = numbered;
  tabButton.addEventListener('click', async () => {
    const switchTargetId =
      isUpperStrip || isLowerLeftStrip ? resolveSwitchTargetForParentStrip(tab) : tab.id;
    await window.tabApi.switch(switchTargetId);
  });
  tabButton.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tabButton.click();
    }
  });

  const closeButton = document.createElement('button');
  closeButton.className = 'tab-close';
  closeButton.type = 'button';
  closeButton.textContent = 'x';
  closeButton.addEventListener('click', async (event) => {
    event.stopPropagation();
    if (isUpperStrip && !tab.isDashboard && !isUpperTabHighlighted(tab)) {
      const result = await window.tabApi.closeUpperDeleteLastLower(tab.id);
      if (!result || !result.ok) {
        await window.tabApi.close(tab.id);
      }
      return;
    }
    await window.tabApi.close(tab.id);
  });

  tabButton.appendChild(titleElement);
  if (!tab.isDashboard) {
    tabButton.appendChild(closeButton);
  }

  if (canDragReorder) {
    // 下段左のミラーは上段と同じ id だが、下段同士の並べ替えに参加させるため kind は lower
    const dragSourceKind = isUpperStrip ? 'upper' : 'lower';
    tabButton.addEventListener('dragstart', (event) => {
      draggingTabId = tab.id;
      draggingStripKind = dragSourceKind;
      draggingLowerMirrorSlot = isLowerLeftStrip;
      tabButton.classList.add('is-dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(tab.id));
    });
    tabButton.addEventListener('dragend', () => {
      draggingTabId = null;
      draggingStripKind = null;
      draggingLowerMirrorSlot = false;
      tabButton.classList.remove('is-dragging');
      clearTabDropMarkers();
    });
    tabButton.addEventListener('dragover', (event) => {
      // dragover では getData が空になるブラウザがあるため、ここはモジュール変数のみ使う
      if (draggingTabId === null || draggingTabId === tab.id || tab.isDashboard) {
        return;
      }
      if (isLowerLeftStrip && draggingStripKind === 'lower') {
        event.preventDefault();
        tabButton.classList.add('is-drop-target');
        event.dataTransfer.dropEffect = 'move';
        return;
      }
      const targetKind = isUpperStrip || isLowerLeftStrip ? 'upper' : strip === 'lower' ? 'lower' : null;
      if (targetKind === null || draggingStripKind !== targetKind) {
        return;
      }
      event.preventDefault();
      tabButton.classList.add('is-drop-target');
      event.dataTransfer.dropEffect = 'move';
    });
    tabButton.addEventListener('dragleave', () => {
      tabButton.classList.remove('is-drop-target');
    });
    tabButton.addEventListener('drop', async (event) => {
      event.preventDefault();
      tabButton.classList.remove('is-drop-target');
      const fromId = draggingTabId ?? readDraggedTabIdFromDataTransfer(event);
      if (fromId === null) {
        return;
      }
      if (isLowerLeftStrip && draggingStripKind === 'lower' && !draggingLowerMirrorSlot) {
        if (fromId === tab.id) {
          return;
        }
        await window.tabApi.reorderLowerToFirstInGroup(tab.id, fromId);
        return;
      }
      if (strip === 'lower' && draggingLowerMirrorSlot) {
        const parentId = fromId;
        const firstLowerId = findFirstLowerSiblingId(parentId);
        if (!firstLowerId || firstLowerId === tab.id) {
          return;
        }
        await window.tabApi.reorder(firstLowerId, tab.id);
        return;
      }
      const targetKind = isUpperStrip || isLowerLeftStrip ? 'upper' : strip === 'lower' ? 'lower' : null;
      if (
        targetKind === null ||
        draggingStripKind !== targetKind ||
        fromId === tab.id ||
        (isUpperStrip && tab.isDashboard)
      ) {
        return;
      }
      await window.tabApi.reorder(fromId, tab.id);
    });
  }

  return tabButton;
}

function createAddTabButton({ lowerStrip = false } = {}) {
  const addTabButton = document.createElement('button');
  addTabButton.type = 'button';
  addTabButton.className = 'tab-add-button';
  addTabButton.textContent = '+';
  addTabButton.title = lowerStrip ? 'New tab (lower strip)' : 'New tab';
  addTabButton.addEventListener('click', async () => {
    if (lowerStrip) {
      const parentId = getUpperContextTabId();
      if (parentId == null) {
        return;
      }
      await window.tabApi.create(undefined, {
        lowerStripOnly: true,
        lowerGroupParentId: parentId,
      });
    } else {
      await window.tabApi.create();
    }
  });
  return addTabButton;
}

function appendTabsAndAddButton(container) {
  let order = 1;
  tabsState
    .filter((t) => !t.lowerStripOnly)
    .forEach((tab) => {
      container.appendChild(createTabItemButton(tab, 'upper', order));
      order += 1;
    });

  container.appendChild(createAddTabButton({ lowerStrip: false }));
}

function isSpacerChromeEffective() {
  const checked = extraTabRowSpacerInput?.checked ?? false;
  const active = getActiveTab();
  return !!(checked && active && !active.isDashboard);
}

/**
 * 余白行: チェック ON 時は左にコンテキスト上段タブ、その右に下段専用タブ + 新規作成
 */
function renderLowerStrip() {
  if (!tabListMirrorElement) {
    return;
  }
  tabListMirrorElement.innerHTML = '';
  const ctx = getUpperContextTabId();
  if (ctx == null) {
    return;
  }
  let order = 1;
  if (isSpacerChromeEffective()) {
    const contextUpper = tabsState.find((t) => t.id === ctx && !t.lowerStripOnly);
    if (contextUpper) {
      tabListMirrorElement.appendChild(createTabItemButton(contextUpper, 'lowerLeft', order));
      order += 1;
    }
  }
  const lowerTabs = tabsState.filter(
    (t) => t.lowerStripOnly && t.lowerGroupParentId === ctx,
  );
  lowerTabs.forEach((tab) => {
    tabListMirrorElement.appendChild(createTabItemButton(tab, 'lower', order));
    order += 1;
  });
  tabListMirrorElement.appendChild(createAddTabButton({ lowerStrip: true }));
}

function renderTabs() {
  tabListElement.innerHTML = '';
  tabListElement.className = 'tab-list';
  appendTabsAndAddButton(tabListElement);
  renderLowerStrip();

  const activeTab = getActiveTab();
  addressInputElement.value = normalizeAddressValue(activeTab?.url);
  syncSpacerChromeUi();
}

function clearTabDropMarkers() {
  const roots = [tabListElement, tabListMirrorElement].filter(Boolean);
  for (const root of roots) {
    root.querySelectorAll('.tab-item.is-drop-target, .tab-item.is-dragging').forEach((element) => {
      element.classList.remove('is-drop-target');
      element.classList.remove('is-dragging');
    });
  }
}

function normalizeAddressValue(url) {
  if (!url) {
    return '';
  }
  if (url.startsWith('file://')) {
    return '';
  }
  return url;
}

async function refreshTabs() {
  tabsState = await window.tabApi.list();
  renderTabs();
}

addressFormElement.addEventListener('submit', async (event) => {
  event.preventDefault();
  let inputUrl = addressInputElement.value.trim();
  if (!inputUrl) {
    return;
  }

  const isHttpUrl = /^https?:\/\//i.test(inputUrl);
  if (isHttpUrl) {
    await window.tabApi.navigate(inputUrl);
    return;
  }

  const looksLikeDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(inputUrl) && !/\s/.test(inputUrl);
  if (looksLikeDomain) {
    await window.tabApi.navigate(`https://${inputUrl}`);
    return;
  }

  const q = encodeURIComponent(inputUrl);
  await window.tabApi.navigate(`https://www.google.com/search?q=${q}`);
});

window.tabApi.onUpdated((tabs) => {
  tabsState = tabs;
  renderTabs();
});

function applyMenuDisplayMode(mode) {
  document.body.classList.remove('menu-mode-iconPopup', 'menu-mode-menuStrip');
  if (mode === 'menuStrip') {
    document.body.classList.add('menu-mode-menuStrip');
  } else {
    document.body.classList.add('menu-mode-iconPopup');
  }
}

function applyTabBarPosition(position) {
  if (!chromeRootElement) {
    return;
  }
  chromeRootElement.dataset.tabPosition = position;
  document.body.classList.remove(
    'tab-position-top',
    'tab-position-bottom',
    'tab-position-left',
    'tab-position-right',
  );
  document.body.classList.add(`tab-position-${position}`);
}

function applyExtraTabRowSpacer(checked) {
  if (extraTabRowSpacerInput) {
    extraTabRowSpacerInput.checked = !!checked;
  }
  syncSpacerChromeUi();
}

function syncSpacerChromeUi() {
  document.body.classList.toggle('chrome-extra-tab-spacer', isSpacerChromeEffective());
}

async function initChromeSettings() {
  if (!window.settingsApi) {
    return;
  }
  const initial = await window.settingsApi.get();
  applyMenuDisplayMode(initial.menuDisplayMode);
  applyTabBarPosition(initial.tabBarPosition);
  applyExtraTabRowSpacer(initial.extraTabRowSpacer);
  if (extraTabRowSpacerInput) {
    extraTabRowSpacerInput.addEventListener('change', async () => {
      await window.settingsApi.set({ extraTabRowSpacer: extraTabRowSpacerInput.checked });
      renderTabs();
    });
  }
  window.settingsApi.onChanged((next) => {
    const prevSpacer = extraTabRowSpacerInput?.checked;
    applyMenuDisplayMode(next.menuDisplayMode);
    applyTabBarPosition(next.tabBarPosition);
    applyExtraTabRowSpacer(next.extraTabRowSpacer);
    if (extraTabRowSpacerInput && prevSpacer !== !!next.extraTabRowSpacer) {
      renderTabs();
    }
  });
}

function wireMenuStrip() {
  const strip = document.getElementById('menuStripBar');
  if (!strip) {
    return;
  }
  strip.querySelectorAll('[data-menu-cat]').forEach((button) => {
    button.addEventListener('click', async () => {
      const cat = button.getAttribute('data-menu-cat');
      if (!cat) {
        return;
      }
      if (cat === 'settings') {
        if (window.settingsApi) {
          await window.settingsApi.openWindow();
        }
        return;
      }
      if (!window.chromeApi) {
        return;
      }
      const rect = button.getBoundingClientRect();
      await window.chromeApi.showMenuCategory(cat, {
        x: rect.left,
        y: rect.bottom,
      });
    });
  });
}

void initChromeSettings();
wireMenuStrip();
refreshTabs();

backButtonElement.addEventListener('click', async () => {
  await window.tabApi.back();
});

forwardButtonElement.addEventListener('click', async () => {
  await window.tabApi.forward();
});

reloadButtonElement.addEventListener('click', async () => {
  await window.tabApi.reload();
});

appIconButtonElement.addEventListener('click', async () => {
  if (!window.chromeApi) {
    return;
  }
  const rect = appIconButtonElement.getBoundingClientRect();
  await window.chromeApi.showMenu({
    x: rect.left,
    y: rect.bottom,
  });
});

minimizeButtonElement.addEventListener('click', async () => {
  await window.chromeApi.minimize();
});

maximizeButtonElement.addEventListener('click', async () => {
  await window.chromeApi.maximizeToggle();
});

closeButtonElement.addEventListener('click', async () => {
  await window.chromeApi.close();
});
