import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSettings, saveSettings } from '../src/settings.js';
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
