import { buildYearIcs, buildTestIcs } from './ics.js';
import { loadCoverage, saveCoverage, coverageStatus } from './settings.js';

const $ = (s) => document.querySelector(s);
const dateFmt = (d) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);

function download(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function initAlerts(getSettings) {
  $('#alerts-card').innerHTML = `
    <h3>Avisos con el móvil bloqueado</h3>
    <p class="hint">Los avisos los hace el Calendario del iPhone, así que llegan aunque la app esté cerrada.</p>
    <ol class="steps">
      <li>En la app Calendario crea un calendario nuevo llamado <b>Rezos</b>.</li>
      <li>Prueba que funciona: <button id="test-btn" class="btn ghost" type="button">Probar aviso (2 min)</button>
        <span class="hint">Abre el archivo y toca «Añadir». Si a los 2 minutos te llega la notificación, todo va bien.</span></li>
      <li>Añade el año entero: <button id="year-btn" class="btn" type="button">Añadir avisos de 12 meses</button>
        <span class="hint">Elige el calendario «Rezos». Si solo se descarga, ábrelo desde Archivos.</span></li>
    </ol>
    <p id="coverage-text" class="hint"></p>`;

  function render() {
    const until = loadCoverage();
    const status = coverageStatus(until, new Date());
    $('#coverage-text').textContent = until ? `Avisos generados hasta el ${dateFmt(until)}.` : 'Todavía no has generado avisos.';
    const banner = $('#renew-banner');
    banner.hidden = status === 'ok';
    $('#renew-text').textContent = {
      none: 'Aún no tienes avisos en el calendario. Genera los de los próximos 12 meses.',
      renew: `Tus avisos se acaban el ${until && dateFmt(until)}. Genera los nuevos y vuelve a importarlos.`,
      expired: 'Tus avisos han caducado. Genera los nuevos y vuelve a importarlos.',
      ok: '',
    }[status];
  }

  function generateYear() {
    const now = new Date();
    const { text, until } = buildYearIcs({ settings: getSettings(), from: now, days: 365, now });
    download('rezos-12-meses.ics', text);
    saveCoverage(until);
    render();
  }

  $('#test-btn').addEventListener('click', () => download('rezos-prueba.ics', buildTestIcs(new Date())));
  $('#year-btn').addEventListener('click', generateYear);
  $('#renew-btn').addEventListener('click', generateYear);
  document.addEventListener('rezos:settings', render);
  document.addEventListener('rezos:view', render);
  document.addEventListener('visibilitychange', render);
  render();
}
