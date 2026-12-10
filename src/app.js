import { computeDay, localYmd, nextPrayer, PRAYERS, METHODS } from './prayers.js';
import { loadSettings, saveSettings, clearCoverage, needsNewCalendar } from './settings.js';
import { initAlerts } from './alerts.js';
import { initCompass } from './compass.js';

const NAMES = {
  fajr: ['Fajr', 'Amanecer'],
  sunrise: ['Salida del sol', 'Fin del Fajr'],
  dhuhr: ['Dhuhr', 'Mediodía'],
  asr: ['Asr', 'Tarde'],
  maghrib: ['Maghrib', 'Atardecer'],
  isha: ['Isha', 'Noche'],
};

const $ = (sel) => document.querySelector(sel);
let settings = loadSettings();
let listKey = '';
let next = null;

const timeFmt = () => new Intl.DateTimeFormat('es-ES', { timeZone: settings.timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
const pad = (n) => String(n).padStart(2, '0');

function renderList(now) {
  const { y, m, d } = localYmd(now, settings.timeZone);
  const key = `${y}-${m}-${d}|${JSON.stringify(settings)}`;
  if (key === listKey) return;
  listKey = key;
  const day = computeDay(y, m, d, settings);
  const fmt = timeFmt();
  $('#prayer-list').innerHTML = PRAYERS.map((p) => `
    <li data-prayer="${p}" class="${p === 'sunrise' ? 'sun' : ''}">
      <span>${NAMES[p][0]}<span class="sub">${NAMES[p][1]}</span></span>
      <span class="t">${fmt.format(day[p])}</span>
    </li>`).join('');
  $('#date-label').textContent = new Intl.DateTimeFormat('es-ES', { timeZone: settings.timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  $('#city-label').textContent = settings.city || 'Mi ubicación';
  next = null; // fuerza recálculo del próximo rezo
}

function markList(now) {
  const { y, m, d } = localYmd(now, settings.timeZone);
  const day = computeDay(y, m, d, settings);
  for (const li of document.querySelectorAll('#prayer-list li[data-prayer]')) {
    const p = li.dataset.prayer;
    li.classList.toggle('past', day[p] <= now);
    li.classList.toggle('next', next.name === p && next.time.getTime() === day[p].getTime());
  }
}

function tick() {
  const now = new Date();
  renderList(now);
  if (!next || next.time <= now) {
    next = nextPrayer(now, settings);
    $('#next-name').textContent = NAMES[next.name][0];
    $('#next-time').textContent = timeFmt().format(next.time);
    markList(now);
  }
  const s = Math.max(0, Math.floor((next.time - now) / 1000));
  $('#countdown').textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function showView(name) {
  for (const v of document.querySelectorAll('.view')) v.classList.toggle('active', v.id === `view-${name}`);
  for (const b of document.querySelectorAll('.tabbar button')) b.setAttribute('aria-selected', String(b.dataset.view === name));
  window.scrollTo(0, 0);
  document.dispatchEvent(new CustomEvent('rezos:view', { detail: name }));
}

function fillSettingsForm() {
  $('#set-city').value = settings.city || '';
  $('#set-lat').value = settings.lat;
  $('#set-lon').value = settings.lon;
  $('#set-method').innerHTML = Object.entries(METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('#set-method').value = settings.method;
  $('#set-madhab').value = settings.madhab;
}

function onSettingsChange() {
  const lat = parseFloat($('#set-lat').value);
  const lon = parseFloat($('#set-lon').value);
  const err = $('#settings-error');
  if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) {
    err.textContent = 'Latitud entre -90 y 90, longitud entre -180 y 180.';
    err.hidden = false;
    return;
  }
  err.hidden = true;
  applySettings({ ...settings, city: $('#set-city').value.trim(), lat, lon, method: $('#set-method').value, madhab: $('#set-madhab').value });
}

// Cambiar ubicación o método deja obsoletos los avisos ya importados: se invalida la cobertura.
function applySettings(next) {
  if (needsNewCalendar(settings, next)) clearCoverage();
  settings = next;
  saveSettings(settings);
  document.dispatchEvent(new CustomEvent('rezos:settings'));
  tick();
}

function useMyLocation() {
  const err = $('#settings-error');
  if (!navigator.geolocation) { err.textContent = 'Este dispositivo no permite obtener la ubicación.'; err.hidden = false; return; }
  navigator.geolocation.getCurrentPosition((pos) => {
    applySettings({ ...settings, city: 'Mi ubicación', lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    fillSettingsForm();
    err.hidden = true;
  }, () => { err.textContent = 'No he podido obtener tu ubicación. Revisa el permiso en Ajustes del iPhone.'; err.hidden = false; });
}

function init() {
  for (const b of document.querySelectorAll('.tabbar button')) b.addEventListener('click', () => showView(b.dataset.view));
  fillSettingsForm();
  for (const id of ['#set-city', '#set-lat', '#set-lon', '#set-method', '#set-madhab']) $(id).addEventListener('change', onSettingsChange);
  $('#geo-btn').addEventListener('click', useMyLocation);
  $('#settings-form').addEventListener('submit', (e) => e.preventDefault());
  initCompass(() => settings);
  initAlerts(() => settings);
  tick();
  setInterval(tick, 1000);
}

init();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
