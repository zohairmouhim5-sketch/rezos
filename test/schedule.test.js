import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueEvents, nextWakeup, isAllowedEndpoint, messageFor, pruneSent } from '../worker/schedule.js';
import { computeDay, DEFAULTS } from '../src/prayers.js';

const day = computeDay(2026, 12, 21);
const sub = (extra = {}) => ({ id: 'a', settings: DEFAULTS, lastSent: {}, testAt: null, ...extra });
const at = (d, ms) => new Date(d.getTime() + ms);

test('dueEvents: el rezo se envía si la alarma llega a tiempo', () => {
  const ev = dueEvents(at(day.asr, 1000), sub());
  assert.deepEqual(ev.map((e) => e.key), ['2026-12-21-asr']);
});
test('dueEvents: con 9 min de retraso se envía, con 11 min ya no', () => {
  assert.equal(dueEvents(at(day.asr, 9 * 60_000), sub()).length, 1);
  assert.equal(dueEvents(at(day.asr, 11 * 60_000), sub()).length, 0);
});
test('dueEvents: nunca envía dos veces el mismo rezo', () => {
  assert.equal(dueEvents(at(day.asr, 1000), sub({ lastSent: { '2026-12-21-asr': 1 } })).length, 0);
});
test('dueEvents: tolera alarma que se adelanta 3 s', () => {
  assert.equal(dueEvents(at(day.asr, -3000), sub()).length, 1);
});
test('dueEvents: no incluye la salida del sol', () => {
  assert.equal(dueEvents(at(day.sunrise, 1000), sub()).length, 0);
});
test('dueEvents: aviso de prueba pendiente', () => {
  const now = new Date('2026-12-21T10:00:00Z');
  assert.deepEqual(dueEvents(now, sub({ testAt: now.getTime() - 1000 })).map((e) => e.key), ['test']);
  assert.equal(dueEvents(now, sub({ testAt: now.getTime() + 60_000 })).length, 0);
});
test('dueEvents: rezo de ayer cuando en la zona local ya es otro día', () => {
  // Coordenadas de Huelva con zona Asia/Tokyo: a la hora del Isha (≈18:42 UTC) en Tokio ya es el día siguiente.
  const s2 = { ...DEFAULTS, timeZone: 'Asia/Tokyo' };
  const ev = dueEvents(at(day.isha, 60_000), sub({ settings: s2 }));
  assert.deepEqual(ev.map((e) => e.key), ['2026-12-21-isha']);
});
test('nextWakeup: el siguiente rezo o prueba más cercano entre todos', () => {
  const now = at(day.dhuhr, 60_000);
  const sent = { lastSent: { '2026-12-21-dhuhr': 1 } };
  assert.equal(nextWakeup(now, [sub(sent)]).getTime(), day.asr.getTime());
  const soon = now.getTime() + 60_000;
  assert.equal(nextWakeup(now, [sub(sent), sub({ ...sent, id: 'b', testAt: soon })]).getTime(), soon);
  assert.equal(nextWakeup(now, []), null);
});
test('isAllowedEndpoint: solo servicios push conocidos', () => {
  assert.ok(isAllowedEndpoint('https://web.push.apple.com/QGx', false));
  assert.ok(isAllowedEndpoint('https://fcm.googleapis.com/fcm/send/x', false));
  assert.ok(isAllowedEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x', false));
  assert.ok(isAllowedEndpoint('https://wns2-db5p.notify.windows.com/w/?token=x', false));
  assert.ok(!isAllowedEndpoint('https://evil.example.com/web.push.apple.com', false));
  assert.ok(!isAllowedEndpoint('http://web.push.apple.com/x', false));
  assert.ok(!isAllowedEndpoint('http://localhost:9999/p', false));
  assert.ok(isAllowedEndpoint('http://localhost:9999/p', true));
  assert.ok(!isAllowedEndpoint('no es url', false));
});
test('messageFor: texto del aviso en español con hora local y ciudad', () => {
  const m = messageFor({ key: '2026-12-21-asr', name: 'asr', time: day.asr }, DEFAULTS);
  assert.equal(m.title, 'Hora de Asr');
  assert.equal(m.body, '15:56 · Huelva');
  assert.equal(m.tag, 'rezo-2026-12-21-asr');
  assert.equal(messageFor({ key: 'test', name: 'test' }, DEFAULTS).title, 'Aviso de prueba');
});
test('pruneSent: conserva solo hoy y ayer', () => {
  const kept = pruneSent({ '2026-12-19-asr': 1, '2026-12-20-isha': 1, '2026-12-21-fajr': 1 }, new Date('2026-12-21T10:00:00Z'), 'Europe/Madrid');
  assert.deepEqual(Object.keys(kept).sort(), ['2026-12-20-isha', '2026-12-21-fajr']);
});

test('una prueba caducada (más de 10 min) se ignora y no provoca alarmas en bucle', () => {
  const now = at(day.dhuhr, 60_000);
  const stale = sub({ testAt: now.getTime() - 11 * 60_000, lastSent: { '2026-12-21-dhuhr': 1 } });
  assert.ok(!dueEvents(now, stale).some((e) => e.key === 'test'));
  assert.equal(nextWakeup(now, [stale]).getTime(), day.asr.getTime());
});

import { validKeys, classify, mergeAlarm } from '../worker/schedule.js';

test('nextWakeup: rezo vencido sin enviar (alarma perdida) despierta ya', () => {
  const now = at(day.asr, 2 * 60_000);
  assert.equal(nextWakeup(now, [sub()]).getTime(), now.getTime());
});
test('nextWakeup: rezo vencido con reintento programado respeta el reintento (abrir la app no lo cancela)', () => {
  const now = at(day.asr, 2 * 60_000);
  const retryAt = now.getTime() + 45_000;
  assert.equal(nextWakeup(now, [sub({ retryAt })]).getTime(), retryAt);
});
test('nextWakeup: prueba fallida no provoca alarma inmediata en bucle', () => {
  const now = at(day.dhuhr, 2 * 60_000);
  const s = sub({ testAt: now.getTime() - 30_000, retryAt: now.getTime() + 60_000, lastSent: { '2026-12-21-dhuhr': 1 } });
  assert.equal(nextWakeup(now, [s]).getTime(), now.getTime() + 60_000);
});
test('validKeys: p256dh de 65 bytes que empieza por 0x04 y auth de 16 bytes', () => {
  const p = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
  const a = Buffer.alloc(16, 1).toString('base64url');
  assert.ok(validKeys({ p256dh: p, auth: a }));
  assert.ok(!validKeys({ p256dh: 'BPk', auth: a }));
  assert.ok(!validKeys({ p256dh: p, auth: 'au' }));
  assert.ok(!validKeys({ p256dh: Buffer.alloc(65, 7).toString('base64url'), auth: a }));
  assert.ok(!validKeys({ p256dh: '!!!', auth: '###' }));
  assert.ok(!validKeys({ p256dh: p.repeat(100), auth: a }));
});
test('classify: 2xx enviado, 404/410 borrar, resto reintentar', () => {
  assert.equal(classify(201), 'sent');
  assert.equal(classify(404), 'remove');
  assert.equal(classify(410), 'remove');
  for (const st of [400, 403, 413, 429, 500, null]) assert.equal(classify(st), 'retry');
});
test('mergeAlarm: no pisa cambios hechos mientras la alarma enviaba', () => {
  const fresh = {
    a: sub({ id: 'a', settings: { ...DEFAULTS, lat: 40 }, testAt: 999 }), // cambió ajustes y pidió prueba durante el envío
    c: sub({ id: 'c' }), // nueva suscripción durante el envío
    // 'b' se dio de baja durante el envío
  };
  const updates = {
    a: { lastSent: { '2026-12-21-asr': 1 }, testAt: null, retryAt: null, fails: 0, testSent: false },
    b: { lastSent: { x: 1 }, testAt: null, retryAt: null, fails: 0 },
    d: { remove: true },
  };
  const out = mergeAlarm(fresh, updates);
  assert.deepEqual(Object.keys(out).sort(), ['a', 'c']);
  assert.equal(out.a.settings.lat, 40);
  assert.equal(out.a.testAt, 999, 'la prueba pedida durante el envío se conserva');
  assert.deepEqual(out.a.lastSent, { '2026-12-21-asr': 1 });
});
test('mergeAlarm: borra la suscripción caducada y la que acumula 10 fallos', () => {
  const fresh = { a: sub({ id: 'a' }), b: sub({ id: 'b' }) };
  const out = mergeAlarm(fresh, { a: { remove: true }, b: { lastSent: {}, testAt: null, retryAt: 1, fails: 10 } });
  assert.deepEqual(Object.keys(out), []);
});
test('mergeAlarm: prueba enviada se limpia aunque siga existiendo', () => {
  const fresh = { a: sub({ id: 'a', testAt: 500 }) };
  const out = mergeAlarm(fresh, { a: { lastSent: {}, testAt: null, testSent: 500, retryAt: null, fails: 0 } });
  assert.equal(out.a.testAt, null);
});
