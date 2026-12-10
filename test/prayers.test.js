import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDay, localYmd, nextPrayer, DEFAULTS } from '../src/prayers.js';

const mins = (d) => d.getUTCHours() * 60 + d.getUTCMinutes();

test('computeDay: orden de rezos y mediodía solar en invierno (Huelva)', () => {
  const t = computeDay(2026, 12, 21);
  assert.ok(t.fajr < t.sunrise && t.sunrise < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha);
  assert.ok(Math.abs(mins(t.dhuhr) - (12 * 60 + 26)) <= 6, `dhuhr UTC ${t.dhuhr.toISOString()}`);
});

test('computeDay: mediodía solar en verano (UTC)', () => {
  const t = computeDay(2027, 6, 21);
  assert.ok(Math.abs(mins(t.dhuhr) - (12 * 60 + 30)) <= 6, `dhuhr UTC ${t.dhuhr.toISOString()}`);
});

test('localYmd usa la zona indicada, no la del sistema', () => {
  assert.deepEqual(localYmd(new Date('2027-03-27T23:30:00Z'), 'Europe/Madrid'), { y: 2027, m: 3, d: 28 });
});

test('nextPrayer tras el Isha devuelve el Fajr de mañana', () => {
  const t = computeDay(2026, 12, 21);
  const now = new Date(t.isha.getTime() + 60_000);
  const n = nextPrayer(now, DEFAULTS);
  const tomorrow = computeDay(2026, 12, 22);
  assert.equal(n.name, 'fajr');
  assert.equal(n.time.getTime(), tomorrow.fajr.getTime());
});

test('nextPrayer justo antes del Fajr devuelve el Fajr de hoy', () => {
  const t = computeDay(2026, 12, 21);
  const n = nextPrayer(new Date(t.fajr.getTime() - 60_000), DEFAULTS);
  assert.equal(n.name, 'fajr');
  assert.equal(n.time.getTime(), t.fajr.getTime());
});

test('nextPrayer nunca devuelve sunrise', () => {
  const t = computeDay(2026, 12, 21);
  const n = nextPrayer(new Date(t.fajr.getTime() + 60_000), DEFAULTS);
  assert.equal(n.name, 'dhuhr');
});
