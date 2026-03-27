const tabListElement = document.getElementById('tabList');
const backButtonElement = document.getElementById('backButton');
const forwardButtonElement = document.getElementById('forwardButton');
const reloadButtonElement = document.getElementById('reloadButton');
const addressFormElement = document.getElementById('addressForm');
const addressInputElement = document.getElementById('addressInput');

let tabsState = [];

function getActiveTab() {
  return tabsState.find((tab) => tab.isActive) || null;
}

function shortenTitle(value) {
  if (!value) {
    return 'New Tab';
  }
  return value;
}

function renderTabs() {
  tabListElement.innerHTML = '';

  tabsState.forEach((tab) => {
    const tabButton = document.createElement('button');
    tabButton.className = `tab-item${tab.isActive ? ' is-active' : ''}`;
    tabButton.type = 'button';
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
    tabButton.appendChild(closeButton);
    tabListElement.appendChild(tabButton);
  });

  const addTabButton = document.createElement('button');
  addTabButton.type = 'button';
  addTabButton.textContent = '+';
  addTabButton.addEventListener('click', async () => {
    await window.tabApi.create();
  });

  tabListElement.appendChild(addTabButton);

  const activeTab = getActiveTab();
  addressInputElement.value = normalizeAddressValue(activeTab?.url);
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
