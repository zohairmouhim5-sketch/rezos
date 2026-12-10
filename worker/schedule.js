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
  let best = null;
  for (const s of subs) {
    const candidates = [nextPrayer(now, s.settings).time.getTime()];
    if (s.testAt && s.testAt > now.getTime() - LATE_MS) candidates.push(Math.max(s.testAt, now.getTime()));
    for (const c of candidates) if (best === null || c < best) best = c;
  }
  return best === null ? null : new Date(best);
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
