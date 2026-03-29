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

function getActiveTab() {
  return tabsState.find((tab) => tab.isActive) || null;
}

function shortenTitle(value) {
  if (!value) {
    return 'New Tab';
  }
  return value;
}

function createTabItemButton(tab) {
  const tabButton = document.createElement('button');
  tabButton.className = `tab-item${tab.isActive ? ' is-active' : ''}`;
  tabButton.type = 'button';
  tabButton.draggable = !tab.isDashboard;
  tabButton.dataset.tabId = String(tab.id);
  const titleElement = document.createElement('span');
  titleElement.className = 'tab-title';
  titleElement.textContent = shortenTitle(tab.title);
  tabButton.addEventListener('click', async () => {
    await window.tabApi.switch(tab.id);
  });

  const closeButton = document.createElement('button');
  closeButton.className = 'tab-close';
  closeButton.type = 'button';
  closeButton.textContent = 'x';
  closeButton.addEventListener('click', async (event) => {
    event.stopPropagation();
    await window.tabApi.close(tab.id);
  });

  tabButton.appendChild(titleElement);
  if (!tab.isDashboard) {
    tabButton.appendChild(closeButton);
  }

  tabButton.addEventListener('dragstart', (event) => {
    draggingTabId = tab.id;
    tabButton.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
  });
  tabButton.addEventListener('dragend', () => {
    draggingTabId = null;
    tabButton.classList.remove('is-dragging');
    clearTabDropMarkers();
  });
  tabButton.addEventListener('dragover', (event) => {
    if (draggingTabId === null || draggingTabId === tab.id || tab.isDashboard) {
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
    if (draggingTabId === null || draggingTabId === tab.id || tab.isDashboard) {
      return;
    }
    await window.tabApi.reorder(draggingTabId, tab.id);
  });

  return tabButton;
}

function appendTabsAndAddButton(container) {
  tabsState.forEach((tab) => {
    container.appendChild(createTabItemButton(tab));
  });

  const addTabButton = document.createElement('button');
  addTabButton.type = 'button';
  addTabButton.className = 'tab-add-button';
  addTabButton.textContent = '+';
  addTabButton.addEventListener('click', async () => {
    await window.tabApi.create();
  });

  container.appendChild(addTabButton);
}

/** 余白行: アクティブタブのみ（+ ボタンなし） */
function renderMirrorActiveTabOnly() {
  if (!tabListMirrorElement) {
    return;
  }
  tabListMirrorElement.innerHTML = '';
  const active = getActiveTab();
  if (!active) {
    return;
  }
  tabListMirrorElement.appendChild(createTabItemButton(active));
}

function renderTabs() {
  tabListElement.innerHTML = '';
  appendTabsAndAddButton(tabListElement);
  renderMirrorActiveTabOnly();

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

  // If it doesn't look like a URL, treat it as a Google search query.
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

/** 設定 ON かつアクティブがダッシュボードでないときだけ余白用の区切り線を表示 */
function syncSpacerChromeUi() {
  const checked = extraTabRowSpacerInput?.checked ?? false;
  const active = getActiveTab();
  const showSpacerChrome = checked && active && !active.isDashboard;
  document.body.classList.toggle('chrome-extra-tab-spacer', showSpacerChrome);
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
    });
  }
  window.settingsApi.onChanged((next) => {
    applyMenuDisplayMode(next.menuDisplayMode);
    applyTabBarPosition(next.tabBarPosition);
    applyExtraTabRowSpacer(next.extraTabRowSpacer);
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
