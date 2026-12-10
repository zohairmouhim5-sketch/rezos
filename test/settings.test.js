import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSettings, saveSettings, loadCoverage, saveCoverage, coverageStatus } from '../src/settings.js';
import { DEFAULTS } from '../src/prayers.js';

const fakeStorage = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test('JSON corrupto devuelve los ajustes por defecto', () => {
  assert.deepEqual(loadSettings(fakeStorage({ 'rezos.settings': '{no json' })), DEFAULTS);
});
test('guardar y leer ajustes, completando con defaults', () => {
  const st = fakeStorage();
  saveSettings({ ...DEFAULTS, lat: 40.4 }, st);
  assert.equal(loadSettings(st).lat, 40.4);
  assert.equal(loadSettings(st).timeZone, 'Europe/Madrid');
});
test('cobertura: sin guardar es null; guardar y leer', () => {
  const st = fakeStorage();
  assert.equal(loadCoverage(st), null);
  const until = new Date('2027-12-09T18:38:00Z');
  saveCoverage(until, st);
  assert.equal(loadCoverage(st).getTime(), until.getTime());
});
test('coverageStatus en sus 4 estados y límites', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const plus = (days) => new Date(now.getTime() + days * 86_400_000);
  assert.equal(coverageStatus(null, now), 'none');
  assert.equal(coverageStatus(plus(100), now), 'ok');
  assert.equal(coverageStatus(plus(21), now), 'ok');
  assert.equal(coverageStatus(plus(20), now), 'renew');
  assert.equal(coverageStatus(plus(-1), now), 'expired');
});

import { needsNewCalendar, clearCoverage } from '../src/settings.js';

test('needsNewCalendar: solo cambian los avisos si cambia ubicación o método', () => {
  assert.equal(needsNewCalendar(DEFAULTS, { ...DEFAULTS, city: 'Otro nombre' }), false);
  assert.equal(needsNewCalendar(DEFAULTS, { ...DEFAULTS, lat: 40 }), true);
  assert.equal(needsNewCalendar(DEFAULTS, { ...DEFAULTS, lon: 0 }), true);
  assert.equal(needsNewCalendar(DEFAULTS, { ...DEFAULTS, method: 'Egyptian' }), true);
  assert.equal(needsNewCalendar(DEFAULTS, { ...DEFAULTS, madhab: 'Hanafi' }), true);
});
test('clearCoverage borra la cobertura guardada', () => {
  const st = fakeStorage();
  st.removeItem = (k) => st.setItem(k, '');
  saveCoverage(new Date('2027-12-09T18:38:00Z'), st);
  clearCoverage(st);
  assert.equal(loadCoverage(st), null);
});

import { savePendingCoverage, loadPendingCoverage, clearPendingCoverage } from '../src/settings.js';

test('cobertura pendiente: guardar, leer y borrar', () => {
  const st = fakeStorage(); st.removeItem = (k) => st.setItem(k, '');
  assert.equal(loadPendingCoverage(st), null);
  const until = new Date('2027-12-09T18:38:00Z');
  savePendingCoverage(until, st);
  assert.equal(loadPendingCoverage(st).getTime(), until.getTime());
  clearPendingCoverage(st);
  assert.equal(loadPendingCoverage(st), null);
});
test('clearCoverage también descarta lo pendiente', () => {
  const st = fakeStorage(); st.removeItem = (k) => st.setItem(k, '');
  savePendingCoverage(new Date('2027-12-09T18:38:00Z'), st);
  clearCoverage(st);
  assert.equal(loadPendingCoverage(st), null);
});
