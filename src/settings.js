import { DEFAULTS } from './prayers.js';

const SETTINGS_KEY = 'rezos.settings';
const COVERAGE_KEY = 'rezos.coverageUntil';
const RENEW_WINDOW_DAYS = 21;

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

export function loadCoverage(storage = localStorage) {
  const raw = storage.getItem(COVERAGE_KEY);
  const d = raw ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export function saveCoverage(until, storage = localStorage) {
  storage.setItem(COVERAGE_KEY, until.toISOString());
}

export function coverageStatus(until, now) {
  if (!until) return 'none';
  const days = (until.getTime() - now.getTime()) / 86_400_000;
  if (days < 0) return 'expired';
  return days < RENEW_WINDOW_DAYS ? 'renew' : 'ok';
}
