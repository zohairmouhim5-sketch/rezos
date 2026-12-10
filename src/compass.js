import { qiblaBearing, angleDelta, headingFromEvent, smoothAngle, HEADING_ALPHA, unwrap, isAligned } from './qibla.js';

const WIND = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
const $ = (s) => document.querySelector(s);

const dialSvg = (() => {
  let t = '';
  for (let a = 0; a < 360; a += 10) {
    const major = a % 90 === 0;
    t += `<line x1="100" y1="${major ? 6 : 8}" x2="100" y2="${major ? 20 : 15}" transform="rotate(${a} 100 100)" stroke="${major ? '#a7f3d0' : '#2f7a60'}" stroke-width="${major ? 2.4 : 1.4}" stroke-linecap="round"/>`;
  }
  const L = (txt, x, y, fill) => `<text x="${x}" y="${y}" fill="${fill}" font-size="15" font-weight="700" text-anchor="middle" font-family="system-ui,sans-serif">${txt}</text>`;
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${t}${L('N', 100, 42, '#34d399')}${L('E', 166, 105, '#a7f3d0')}${L('S', 100, 170, '#a7f3d0')}${L('O', 34, 105, '#a7f3d0')}</svg>`;
})();

const needleSvg = `<svg viewBox="0 0 200 200" aria-hidden="true">
  <path d="M100 52 L112 108 L100 98 L88 108 Z" fill="#a7f3d0"/>
  <circle cx="100" cy="100" r="6" fill="#04251c" stroke="#a7f3d0" stroke-width="2"/>
  <rect x="88" y="26" width="24" height="24" rx="3" fill="#0b0f0e" stroke="#fbbf24" stroke-width="1.4"/>
  <rect x="88" y="33" width="24" height="4" fill="#fbbf24"/>
</svg>`;

export function initCompass(getSettings) {
  const root = $('#qibla-root');
  root.innerHTML = `
    <h2 class="view-title">Qibla</h2>
    <div class="card compass-card">
      <div id="compass" class="compass">
        <div class="ring"></div>
        <div class="notch"></div>
        <div id="dial" class="layer">${dialSvg}</div>
        <div id="needle" class="layer">${needleSvg}</div>
      </div>
      <p id="qibla-deg" class="qibla-deg"></p>
      <p id="qibla-status" class="hint" role="status">Pulsa el botón y gira el móvil hasta que la flecha apunte arriba.</p>
      <button id="compass-btn" class="btn" type="button">Activar brújula</button>
    </div>`;

  let target = 0;
  let heading = null;
  let active = false;
  let noSensorTimer = null;
  let wasAligned = false;
  let dialAngle = 0; // ángulos continuos (sin saltos de 360°)
  let needleAngle = 0;
  let frame = 0;

  const status = (txt) => { $('#qibla-status').textContent = txt; };

  function updateTarget() {
    const s = getSettings();
    target = qiblaBearing(s.lat, s.lon);
    $('#compass').dataset.target = target.toFixed(1);
    $('#qibla-deg').textContent = `Qibla: ${Math.round(target)}° ${WIND[Math.round(target / 22.5) % 16]}`;
    draw();
  }

  function draw() {
    frame = 0;
    const h = heading ?? 0;
    const delta = heading === null ? target : angleDelta(h, target);
    dialAngle = unwrap(dialAngle, -h);
    needleAngle = unwrap(needleAngle, delta);
    $('#dial').style.transform = `rotate(${dialAngle.toFixed(1)}deg)`;
    $('#needle').style.transform = `rotate(${needleAngle.toFixed(1)}deg)`;
    const aligned = heading !== null && isAligned(delta, wasAligned);
    $('#compass').classList.toggle('aligned', aligned);
    if (aligned && !wasAligned) { navigator.vibrate?.(30); status('¡Estás mirando hacia la Meca!'); }
    if (!aligned && wasAligned) status('Gira hasta que la flecha apunte arriba y el aro brille.');
    wasAligned = aligned;
  }

  function onOrientation(e) {
    const h = headingFromEvent(e);
    if (h === null) return;
    clearTimeout(noSensorTimer);
    heading = heading === null ? h : smoothAngle(heading, h, HEADING_ALPHA);
    const acc = e.webkitCompassAccuracy;
    if (typeof acc === 'number' && (acc < 0 || acc > 25)) status('Calibra la brújula: mueve el móvil dibujando un 8.');
    if (!frame) frame = requestAnimationFrame(draw); // como mucho un dibujo por fotograma
  }

  async function activate() {
    if (active) return;
    try {
      const DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          status('Permiso denegado. En iPhone: Ajustes › Safari › Movimiento y orientación; luego recarga la app.');
          return;
        }
      }
      active = true;
      $('#compass-btn').hidden = true;
      status('Buscando la brújula…');
      window.addEventListener('deviceorientationabsolute', onOrientation);
      window.addEventListener('deviceorientation', onOrientation);
      noSensorTimer = setTimeout(() => {
        status('Este dispositivo no tiene brújula. Abre la app en tu iPhone.');
        $('#compass-btn').hidden = false;
        active = false;
        window.removeEventListener('deviceorientationabsolute', onOrientation);
        window.removeEventListener('deviceorientation', onOrientation);
      }, 2000);
    } catch {
      status('No he podido activar la brújula en este dispositivo.');
    }
  }

  $('#compass-btn').addEventListener('click', activate);
  document.addEventListener('rezos:settings', updateTarget);
  updateTarget();
}
