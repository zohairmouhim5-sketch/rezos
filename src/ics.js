import { computeDay, localYmd } from './prayers.js';

const NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const RENEW_DAYS_BEFORE = 14;
const enc = new TextEncoder();

// Plegado RFC 5545: máx. 75 octetos por línea física, sin partir caracteres UTF-8.
export function foldLine(line) {
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // las continuaciones llevan un espacio inicial
    if (bytes + n > limit) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const escapeText = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const ymdLabel = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

function vevent({ uid, start, summary, description, now, minutes = 10 }) {
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${fmt(now)}`,
    `SEQUENCE:${Math.floor(now.getTime() / 60_000)}`, // crece con cada generación: reimportar actualiza en vez de ignorar
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(new Date(start.getTime() + minutes * 60_000))}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(summary)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
  ];
}

function wrap(lines) {
  const head = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//rezos//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Rezos'];
  return [...head, ...lines, 'END:VCALENDAR'].map(foldLine).join('\r\n') + '\r\n';
}

export function buildYearIcs({ settings, from, days = 365, now }) {
  const { y, m, d } = localYmd(from, settings.timeZone);
  const lines = [];
  let until = null;
  let renewAt = null;
  for (let i = 0; i < days; i++) {
    const t = computeDay(y, m, d + i, settings);
    const label = ymdLabel(y, m, d + i);
    for (const key of Object.keys(NAMES)) {
      lines.push(...vevent({
        uid: `${label}-${key}@rezos.app`,
        start: t[key],
        summary: `Hora de ${NAMES[key]}`,
        description: `Rezo de ${NAMES[key]}`,
        now,
      }));
    }
    if (i === Math.max(0, days - 1 - RENEW_DAYS_BEFORE)) renewAt = { start: t.dhuhr, label };
    if (i === days - 1) until = t.isha;
  }
  lines.push(...vevent({
    uid: 'renew@rezos.app', // fijo: el aviso de renovación nuevo sustituye al del año anterior
    start: renewAt.start,
    summary: 'Renueva tus rezos',
    description: 'Tus avisos de rezo se acaban pronto. Abre la app Rezos, genera el calendario de 12 meses y vuelve a importarlo en el calendario "Rezos".',
    now,
    minutes: 30,
  }));
  return { text: wrap(lines), until };
}

export function buildTestIcs(now) {
  const start = new Date(now.getTime() + 2 * 60_000);
  return wrap(vevent({
    uid: `test-${now.getTime()}@rezos.app`,
    start,
    summary: 'Aviso de prueba de Rezos',
    description: 'Si ves esta notificación, los avisos del calendario funcionan en tu móvil.',
    now,
    minutes: 5,
  }));
}
