const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULTS = {
  menuDisplayMode: 'iconPopup',
  tabBarPosition: 'top',
  extraTabRowSpacer: false,
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'appSettings.json');
}

function loadSettings() {
  try {
    const settingsPath = getSettingsPath();
    if (!fs.existsSync(settingsPath)) {
      return { ...DEFAULTS };
    }
    const raw = fs.readFileSync(settingsPath, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

function saveSettings(partial) {
  const next = { ...loadSettings(), ...partial };
  fs.mkdirSync(path.dirname(getSettingsPath()), { recursive: true });
  fs.writeFileSync(getSettingsPath(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

module.exports = {
  loadSettings,
  saveSettings,
  DEFAULTS,
};
