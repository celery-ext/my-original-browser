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
  const maxLength = 18;
  if (!value) {
    return 'New Tab';
  }
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}

function renderTabs() {
  tabListElement.innerHTML = '';

  tabsState.forEach((tab) => {
    const tabButton = document.createElement('button');
    tabButton.className = `tab-item${tab.isActive ? ' is-active' : ''}`;
    tabButton.type = 'button';
    tabButton.textContent = shortenTitle(tab.title);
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
  addressInputElement.value = activeTab?.url || '';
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

  if (!/^https?:\/\//i.test(inputUrl)) {
    inputUrl = `https://${inputUrl}`;
  }

  await window.tabApi.navigate(inputUrl);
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
