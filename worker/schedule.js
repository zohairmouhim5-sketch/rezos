import { computeDay, localYmd, nextPrayer } from '../src/prayers.js';

const ALERTABLE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const LATE_MS = 10 * 60_000; // un aviso con hasta 10 min de retraso aún se envía
const EARLY_MS = 5_000; // la alarma puede dispararse unos segundos antes
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

const label = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

export function dueEvents(now, sub) {
  const t = now.getTime();
  const { y, m, d } = localYmd(now, sub.settings.timeZone);
  const events = [];
  for (const offset of [-1, 0]) {
    const times = computeDay(y, m, d + offset, sub.settings);
    const ymd = label(y, m, d + offset);
    for (const name of ALERTABLE) {
      const key = `${ymd}-${name}`;
      const pt = times[name].getTime();
      if (pt > t - LATE_MS && pt <= t + EARLY_MS && !sub.lastSent?.[key]) events.push({ key, name, time: times[name] });
    }
  }
  if (sub.testAt && sub.testAt <= t + EARLY_MS && sub.testAt > t - LATE_MS) events.push({ key: 'test', name: 'test', time: new Date(sub.testAt) });
  return events;
}

export function nextWakeup(now, subs) {
  const t = now.getTime();
  let best = null;
  for (const s of subs) {
    const candidates = [nextPrayer(now, s.settings).time.getTime()];
    if (s.testAt && s.testAt > t) candidates.push(s.testAt);
    // Avisos vencidos sin enviar: ya mismo, o en el reintento programado si lo hay (evita bucles y que abrir la app lo cancele).
    if (dueEvents(now, s).length) candidates.push(s.retryAt && s.retryAt > t ? s.retryAt : t);
    for (const c of candidates) if (best === null || c < best) best = c;
  }
  return best === null ? null : new Date(best);
}

const MAX_FAILS = 10;

// Claves de suscripción válidas: p256dh = punto P-256 sin comprimir (65 bytes, 0x04...), auth = 16 bytes.
export function validKeys(keys) {
  const dec = (v, max) => {
    if (typeof v !== 'string' || v.length > max || !/^[A-Za-z0-9_-]+$/.test(v)) return null;
    try { return Uint8Array.from(atob(v.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (v.length % 4)) % 4)), (c) => c.charCodeAt(0)); } catch { return null; }
  };
  const p = dec(keys?.p256dh, 100);
  const a = dec(keys?.auth, 40);
  return !!(p && a && p.length === 65 && p[0] === 4 && a.length === 16);
}

export function classify(status) {
  if (status >= 200 && status < 300) return 'sent';
  if (status === 404 || status === 410) return 'remove';
  return 'retry';
}

// Aplica el resultado de una alarma sobre el estado RELEÍDO del almacén, para no pisar cambios hechos durante el envío.
export function mergeAlarm(fresh, updates) {
  const out = { ...fresh };
  for (const [id, u] of Object.entries(updates)) {
    if (!out[id]) continue; // dada de baja durante el envío: no se resucita
    if (u.remove || (u.fails ?? 0) >= MAX_FAILS) { delete out[id]; continue; }
    const s = { ...out[id], lastSent: u.lastSent, retryAt: u.retryAt, fails: u.fails };
    if (u.testSent && s.testAt === u.testSent) s.testAt = null; // solo se limpia la prueba que se envió
    out[id] = s;
  }
  return out;
}

export function isAllowedEndpoint(url, allowLocal) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (allowLocal && u.protocol === 'http:' && u.hostname === 'localhost') return true;
  return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname));
}

export function messageFor(event, settings) {
  if (event.name === 'test') return { title: 'Aviso de prueba', body: 'Los avisos de Rezos funcionan ✅', tag: 'rezo-test' };
  const hhmm = new Intl.DateTimeFormat('es-ES', { timeZone: settings.timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(event.time);
  return { title: `Hora de ${NAMES[event.name]}`, body: `${hhmm} · ${settings.city || 'Mi ubicación'}`, tag: `rezo-${event.key}` };
}

export function pruneSent(lastSent, now, timeZone) {
  const { y, m, d } = localYmd(now, timeZone);
  const keep = new Set([label(y, m, d), label(y, m, d - 1)]);
  return Object.fromEntries(Object.entries(lastSent || {}).filter(([k]) => keep.has(k.slice(0, 10))));
}
