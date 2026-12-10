import { DEFAULTS } from './prayers.js';

const SETTINGS_KEY = 'rezos.settings';

export function loadSettings(storage = localStorage) {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings, storage = localStorage) {
  storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
