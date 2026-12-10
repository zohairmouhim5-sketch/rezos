import { DEFAULTS } from './prayers.js';

const SETTINGS_KEY = 'rezos.settings';
const COVERAGE_KEY = 'rezos.coverageUntil';
const PENDING_KEY = 'rezos.pendingUntil';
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

export function clearCoverage(storage = localStorage) {
  storage.removeItem(COVERAGE_KEY);
  storage.removeItem(PENDING_KEY);
}

// Archivo generado pero aún no confirmado como añadido al calendario.
export function savePendingCoverage(until, storage = localStorage) {
  storage.setItem(PENDING_KEY, until.toISOString());
}

export function loadPendingCoverage(storage = localStorage) {
  const raw = storage.getItem(PENDING_KEY);
  const d = raw ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export function clearPendingCoverage(storage = localStorage) {
  storage.removeItem(PENDING_KEY);
}

// Los avisos del calendario dependen de ubicación y método; cambiar el nombre de la ciudad no los afecta.
export function needsNewCalendar(a, b) {
  return ['lat', 'lon', 'method', 'madhab'].some((k) => a[k] !== b[k]);
}
