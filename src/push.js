// Avisos push: suscribe este dispositivo en el Worker (/api/*, mismo origen).
const $ = (s) => document.querySelector(s);

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const keyToBytes = (b64) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function api(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

export function initPush(getSettings) {
  $('#alerts-card').innerHTML = `
    <h3>Avisos</h3>
    <p id="push-status" class="hint"></p>
    <div class="push-actions">
      <button id="push-on" class="btn" type="button" hidden>Activar avisos</button>
      <button id="push-test" class="btn ghost" type="button" hidden>Probar aviso (1 min)</button>
      <button id="push-off" class="btn ghost" type="button" hidden>Desactivar avisos</button>
    </div>
    <p id="push-msg" class="hint" role="status"></p>`;

  const show = (on, test, off) => { $('#push-on').hidden = !on; $('#push-test').hidden = !test; $('#push-off').hidden = !off; };
  const msg = (t) => { $('#push-msg').textContent = t; };
  const status = (t) => { $('#push-status').textContent = t; };
  const currentSub = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
  const send = (sub) => api('/api/subscribe', { subscription: sub.toJSON(), settings: getSettings() });

  async function render() {
    if (!supported()) {
      show(false, false, false);
      status(isIOS() && !isStandalone()
        ? 'Para recibir avisos en el iPhone: en Safari pulsa Compartir › «Añadir a pantalla de inicio» y abre Rezos desde ese icono.'
        : 'Este navegador no admite avisos. Usa la app instalada en tu iPhone.');
      return null;
    }
    if (Notification.permission === 'denied') {
      show(false, false, false);
      status('Has bloqueado los avisos. Actívalos en Ajustes › Notificaciones › Rezos › Permitir notificaciones.');
      return null;
    }
    const sub = await currentSub();
    if (sub) { status('Avisos activados ✅ Te llegará un mensaje en cada rezo, aunque el móvil esté bloqueado.'); show(false, true, true); }
    else { status('Avisos desactivados. Actívalos para recibir un mensaje en cada rezo.'); show(true, false, false); }
    return sub;
  }

  $('#push-on').addEventListener('click', async () => {
    msg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { await render(); return; }
      const { publicKey } = await api('/api/vapid');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
      await send(sub);
      await render();
    } catch (e) {
      msg(`No he podido activar los avisos: ${e.message}`);
    }
  });

  $('#push-test').addEventListener('click', async () => {
    try {
      const sub = await currentSub();
      await api('/api/test', { endpoint: sub.endpoint });
      msg('Te llegará un aviso de prueba en 1 minuto. Puedes bloquear el móvil.');
    } catch (e) { msg(`No he podido pedir la prueba: ${e.message}`); }
  });

  $('#push-off').addEventListener('click', async () => {
    try {
      const sub = await currentSub();
      if (sub) { await api('/api/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
      msg('');
      await render();
    } catch (e) { msg(`No he podido desactivar los avisos: ${e.message}`); }
  });

  // Mantener el servidor al día: al abrir la app y al cambiar ubicación o método.
  const resync = async () => {
    if (!supported()) return;
    const sub = await currentSub();
    if (sub) await send(sub).catch((e) => msg(`No he podido actualizar los avisos: ${e.message}`));
  };
  document.addEventListener('rezos:settings', resync);
  render().then((sub) => { if (sub) resync(); }).catch(() => {});
}
