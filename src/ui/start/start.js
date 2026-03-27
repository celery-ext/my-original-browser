const STORAGE_KEY = 'myOriginalBrowser.dashboard.widgets.v1';

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function safeParse(json, fallback) {
  try {
    return JSON.parse(json);
  } catch {
    return fallback;
  }
}

function loadWidgets() {
  const raw = localStorage.getItem(STORAGE_KEY);
  const parsed = safeParse(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

function saveWidgets(widgets) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets));
}

function widgetTitle(type) {
  switch (type) {
    case 'clock':
      return 'Clock';
    case 'quickLinks':
      return 'Quick links';
    case 'notes':
      return 'Notes';
    default:
      return 'Widget';
  }
}

function renderWidgetCard(widget) {
  const card = document.createElement('div');
  card.className = 'widget-card';
  card.dataset.widgetId = widget.id;
  card.dataset.widgetType = widget.type;

  const header = document.createElement('div');
  header.className = 'widget-header';

  const title = document.createElement('div');
  title.className = 'widget-title';
  title.textContent = widgetTitle(widget.type);

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'widget-remove';
  removeButton.textContent = '×';
  removeButton.addEventListener('click', () => {
    removeWidget(widget.id);
  });

  header.appendChild(title);
  header.appendChild(removeButton);

  card.appendChild(header);

  if (widget.type === 'clock') {
    const timeEl = document.createElement('div');
    timeEl.textContent = '--:--:--';
    timeEl.id = `clock-${widget.id}`;
    card.appendChild(timeEl);
  } else if (widget.type === 'quickLinks') {
    const linksWrap = document.createElement('div');
    linksWrap.className = 'row';
    linksWrap.style.flexWrap = 'wrap';
    card.appendChild(linksWrap);
  } else if (widget.type === 'notes') {
    const notesWrap = document.createElement('div');
    const textarea = document.createElement('textarea');
    textarea.value = widget.config?.text || '';
    textarea.addEventListener('input', () => {
      const next = getWidgets().map((w) =>
        w.id === widget.id ? { ...w, config: { ...w.config, text: textarea.value } } : w,
      );
      widgets = next;
      saveWidgets(widgets);
    });
    notesWrap.appendChild(textarea);
    card.appendChild(notesWrap);
  }

  return card;
}

let widgets = [];
const clockIntervals = new Map();

function getWidgets() {
  return widgets;
}

function setWidgets(nextWidgets) {
  widgets = nextWidgets;
  saveWidgets(widgets);
  renderAll();
}

function removeWidget(id) {
  const next = widgets.filter((w) => w.id !== id);
  widgets = next;
  saveWidgets(widgets);
  renderAll();
}

function renderQuickLinks(widget, card) {
  const linksWrap = card.querySelector('.row');
  if (!linksWrap) return;
  linksWrap.innerHTML = '';

  const links = Array.isArray(widget.config?.links) ? widget.config.links : [];
  if (links.length === 0) {
    const empty = document.createElement('div');
    empty.style.color = '#666';
    empty.textContent = 'No links yet.';
    linksWrap.appendChild(empty);
    return;
  }

  links.forEach((link) => {
    const a = document.createElement('a');
    a.href = link;
    a.textContent = link.replace(/^https?:\/\//i, '').slice(0, 20);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'inline-block';
    a.style.padding = '6px 10px';
    a.style.border = '1px solid #ddd';
    a.style.borderRadius = '8px';
    a.style.background = '#fff';
    a.style.textDecoration = 'none';
    linksWrap.appendChild(a);
  });
}

function renderClock(widget) {
  const timeEl = document.getElementById(`clock-${widget.id}`);
  if (!timeEl) return;

  const update = () => {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    timeEl.textContent = `${hh}:${mm}:${ss}`;
  };

  update();
  const intervalId = setInterval(update, 1000);
  clockIntervals.set(widget.id, intervalId);
}

function renderAll() {
  const widgetsEl = document.getElementById('widgets');
  widgetsEl.innerHTML = '';

  // Prevent duplicated intervals on re-render.
  for (const intervalId of clockIntervals.values()) {
    clearInterval(intervalId);
  }
  clockIntervals.clear();

  widgets.forEach((widget) => {
    const card = renderWidgetCard(widget);
    widgetsEl.appendChild(card);

    if (widget.type === 'clock') {
      renderClock(widget);
    }

    if (widget.type === 'quickLinks') {
      renderQuickLinks(widget, card);
    }
  });
}

function parseLinksFromInput(value) {
  return value
    .split(/[\n,]/g)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.startsWith('http://') || s.startsWith('https://') ? s : `https://${s}`));
}

function showModal() {
  document.getElementById('modalBackdrop').style.display = 'flex';
}

function hideModal() {
  document.getElementById('modalBackdrop').style.display = 'none';
}

function renderConfigArea(widgetType) {
  const area = document.getElementById('widgetConfigArea');
  area.innerHTML = '';

  if (widgetType === 'clock') {
    const p = document.createElement('div');
    p.style.color = '#666';
    p.textContent = 'No config required.';
    area.appendChild(p);
    return;
  }

  if (widgetType === 'quickLinks') {
    const field = document.createElement('div');
    field.className = 'field';
    field.style.margin = '0';

    const label = document.createElement('label');
    label.textContent = 'Links (URL or domain, separated by comma or new line)';
    field.appendChild(label);

    const textarea = document.createElement('textarea');
    textarea.id = 'quickLinksInput';
    textarea.placeholder = 'https://example.com\nexample.org';
    field.appendChild(textarea);
    area.appendChild(field);
    return;
  }

  if (widgetType === 'notes') {
    const field = document.createElement('div');
    field.className = 'field';
    field.style.margin = '0';

    const label = document.createElement('label');
    label.textContent = 'Initial text';
    field.appendChild(label);

    const textarea = document.createElement('textarea');
    textarea.id = 'notesInput';
    textarea.placeholder = 'Write something...';
    field.appendChild(textarea);
    area.appendChild(field);
    return;
  }
}

function confirmAddWidget() {
  const type = document.getElementById('widgetType').value;
  const id = uid();

  let config = {};
  if (type === 'quickLinks') {
    const raw = document.getElementById('quickLinksInput').value || '';
    config = { links: parseLinksFromInput(raw) };
  } else if (type === 'notes') {
    const raw = document.getElementById('notesInput').value || '';
    config = { text: raw };
  }

  widgets = [
    ...widgets,
    {
      id,
      type,
      config,
    },
  ];

  saveWidgets(widgets);
  hideModal();
  renderAll();
}

document.addEventListener('DOMContentLoaded', () => {
  widgets = loadWidgets();

  const widgetsEl = document.getElementById('widgets');
  if (!widgetsEl) {
    return;
  }

  document.getElementById('openAddWidgetModal').addEventListener('click', () => {
    renderConfigArea(document.getElementById('widgetType').value);
    showModal();
  });

  document.getElementById('cancelAddWidget').addEventListener('click', () => {
    hideModal();
  });

  document.getElementById('confirmAddWidget').addEventListener('click', () => {
    confirmAddWidget();
  });

  document.getElementById('widgetType').addEventListener('change', (event) => {
    renderConfigArea(event.target.value);
  });

  renderConfigArea(document.getElementById('widgetType').value);
  renderAll();
});

