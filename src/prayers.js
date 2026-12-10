import { Coordinates, CalculationMethod, Madhab, PrayerTimes } from 'adhan';

export const DEFAULTS = {
  lat: 37.2614,
  lon: -6.9447,
  city: 'Huelva',
  timeZone: 'Europe/Madrid',
  method: 'MuslimWorldLeague',
  madhab: 'Shafi',
};

export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ALERTABLE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const METHODS = {
  MuslimWorldLeague: 'Liga Mundial Musulmana',
  Egyptian: 'Autoridad General Egipcia',
  Karachi: 'Universidad de Ciencias Islámicas de Karachi',
  UmmAlQura: 'Umm al-Qura (La Meca)',
  Dubai: 'Dubái',
  MoonsightingCommittee: 'Moonsighting Committee',
  NorthAmerica: 'ISNA (Norteamérica)',
  Kuwait: 'Kuwait',
  Qatar: 'Catar',
  Singapore: 'Singapur',
  Tehran: 'Teherán',
  Turkey: 'Turquía (Diyanet)',
};

// adhan lee año/mes/día del Date en hora LOCAL del runtime: construimos el Date a partir de (y, m, d).
export function computeDay(y, m, d, s = DEFAULTS) {
  const params = CalculationMethod[s.method]();
  params.madhab = Madhab[s.madhab];
  const t = new PrayerTimes(new Coordinates(s.lat, s.lon), new Date(y, m - 1, d), params);
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

export function localYmd(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

export function nextPrayer(now, s = DEFAULTS) {
  const { y, m, d } = localYmd(now, s.timeZone);
  for (let offset = 0; offset <= 1; offset++) {
    const day = computeDay(y, m, d + offset, s); // Date normaliza d+1 al mes siguiente
    for (const name of ALERTABLE) {
      if (day[name] > now) return { name, time: day[name] };
    }
  }
  throw new Error('No se pudo calcular el próximo rezo');
}
