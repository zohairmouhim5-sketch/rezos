import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildYearIcs, buildTestIcs, foldLine } from '../src/ics.js';
import { DEFAULTS, computeDay } from '../src/prayers.js';

const unfold = (t) => t.replace(/\r\n[ \t]/g, '');
const events = (text) => unfold(text).split('BEGIN:VEVENT\r\n').slice(1).map((e) => e.split('END:VEVENT')[0]);
const field = (ev, name) => (ev.match(new RegExp(`^${name}[:;][^\\r\\n]*`, 'm')) || [''])[0].replace(/^[^:]*:/, '');
const parseUtc = (s) => new Date(s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'));
const NOW = new Date('2026-12-10T10:00:00Z');
const gen = (from, days) => buildYearIcs({ settings: DEFAULTS, from: new Date(from), days, now: NOW });

test('5 días generan 25 rezos con alerta + 1 evento de renovación', () => {
  const evs = events(gen('2027-03-26T12:00:00Z', 5).text);
  assert.equal(evs.length, 26);
  for (const e of evs) assert.match(e, /BEGIN:VALARM[\s\S]*ACTION:DISPLAY[\s\S]*TRIGGER:PT0S[\s\S]*END:VALARM/);
  assert.equal(new Set(evs.map((e) => field(e, 'UID'))).size, 26);
});

test('UID estable por rezo y día', () => {
  const uids = events(gen('2027-03-26T12:00:00Z', 2).text).map((e) => field(e, 'UID'));
  assert.ok(uids.includes('2027-03-26-fajr@rezos.app'));
  assert.ok(uids.includes('2027-03-27-isha@rezos.app'));
});

test('no hay eventos de salida del sol', () => {
  const text = unfold(gen('2027-03-26T12:00:00Z', 3).text).toLowerCase();
  assert.ok(!text.includes('sunrise') && !text.includes('salida del sol'));
});

test('cambio horario 28-mar-2027: en UTC no hay salto, en hora local el reloj salta +1 h', () => {
  const evs = events(gen('2027-03-27T12:00:00Z', 2).text);
  const get = (day) => parseUtc(field(evs.find((e) => field(e, 'UID') === `${day}-dhuhr@rezos.app`), 'DTSTART'));
  const a = get('2027-03-27'), b = get('2027-03-28');
  const utcDiffMin = (b - a) / 60000 - 1440; // desviación respecto a 24 h exactas
  assert.ok(Math.abs(utcDiffMin) <= 5, `desviación UTC ${utcDiffMin}`);
  const local = (d) => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false }).format(d).split(':').map(Number); return p[0] * 60 + p[1]; };
  assert.ok(Math.abs(local(b) - local(a) - 60) <= 5, `salto local ${local(b) - local(a)}`);
});

test('365 días: 1825 rezos + 1 renovación, UIDs únicos, renovación 14 días antes del final', () => {
  const { text, until } = gen('2026-12-10T12:00:00Z', 365);
  const evs = events(text);
  assert.equal(evs.length, 1826);
  assert.equal(new Set(evs.map((e) => field(e, 'UID'))).size, 1826);
  const renew = evs.find((e) => field(e, 'SUMMARY') === 'Renueva tus rezos');
  assert.ok(renew);
  const last = computeDay(2027, 12, 9);
  assert.equal(until.getTime(), last.isha.getTime());
  const expected = computeDay(2027, 11, 25).dhuhr; // índice 350 = 14 días antes del último día
  assert.equal(parseUtc(field(renew, 'DTSTART')).getTime(), expected.getTime());
});

test('foldLine: ≤ 75 octetos por línea física y sin partir caracteres', () => {
  const line = 'SUMMARY:' + 'ñ'.repeat(60);
  const folded = foldLine(line);
  for (const l of folded.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, `${Buffer.byteLength(l)} octetos`);
  assert.equal(folded.replace(/\r\n /g, ''), line);
});

test('saltos CRLF y cierre correcto', () => {
  const { text } = gen('2027-03-26T12:00:00Z', 2);
  assert.ok(!/(^|[^\r])\n/.test(text));
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n'));
});

test('buildTestIcs crea un único aviso a +2 min con alerta', () => {
  const evs = events(buildTestIcs(NOW));
  assert.equal(evs.length, 1);
  assert.equal(parseUtc(field(evs[0], 'DTSTART')).getTime(), NOW.getTime() + 120_000);
  assert.match(evs[0], /TRIGGER:PT0S/);
});

test('el evento de renovación tiene UID fijo: renovar sustituye al anterior', () => {
  const uid = (from) => events(gen(from, 365).text).filter((e) => field(e, 'SUMMARY') === 'Renueva tus rezos').map((e) => field(e, 'UID'));
  assert.deepEqual(uid('2026-12-10T12:00:00Z'), ['renew@rezos.app']);
  assert.deepEqual(uid('2027-11-20T12:00:00Z'), ['renew@rezos.app']);
});

test('todos los eventos llevan SEQUENCE creciente con la fecha de generación', () => {
  const seqs = (now) => events(buildYearIcs({ settings: DEFAULTS, from: new Date('2027-03-26T12:00:00Z'), days: 2, now }).text).map((e) => Number(field(e, 'SEQUENCE')));
  const a = seqs(new Date('2026-12-10T10:00:00Z')), b = seqs(new Date('2026-12-10T10:05:00Z'));
  assert.ok(a.every((n) => Number.isInteger(n) && n > 0));
  assert.ok(b.every((n, i) => n > a[i]));
});
