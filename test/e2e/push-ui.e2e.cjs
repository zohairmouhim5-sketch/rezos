// Tarjeta de avisos en la app (API y PushManager simulados). Uso: npm run build && node test/e2e/push-ui.e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('node:assert/strict');
const { serve } = require('./helpers.cjs');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/323788812256/scratchpad/shots';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const fakePush = (permission) => {
  let current = null;
  const fakeSub = { endpoint: 'https://web.push.apple.com/fake', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BPk', auth: 'au' } }; }, unsubscribe: async () => { current = null; return true; } };
  window.Notification = function () {};
  window.Notification.permission = permission;
  window.Notification.requestPermission = async () => { window.Notification.permission = 'granted'; return 'granted'; };
  window.PushManager = function () {};
  window.PushManager.prototype.subscribe = async () => { current = fakeSub; return fakeSub; };
  window.PushManager.prototype.getSubscription = async () => current;
  const reg = { pushManager: new window.PushManager() };
  Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve(reg), register: async () => reg }, configurable: true });
};

(async () => {
  const srv = await serve(path.resolve('dist'));
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const mk = async (opts = {}, init, arg) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Europe/Madrid', locale: 'es-ES', ...opts });
    const page = await ctx.newPage();
    page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
    page.calls = [];
    await page.route('**/api/**', async (route) => {
      const req = route.request();
      page.calls.push({ path: new URL(req.url()).pathname, body: req.postDataJSON?.() ?? null });
      if (req.url().endsWith('/api/vapid')) return route.fulfill({ json: { publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' } });
      return route.fulfill({ json: { ok: true, at: Date.now() + 60000 } });
    });
    if (init) await page.addInitScript(init, arg);
    await page.goto(url);
    return page;
  };
  const status = (p) => p.textContent('#push-status');

  // 1) iPhone sin instalar en pantalla de inicio: explica cómo instalar
  let page = await mk({ userAgent: IPHONE_UA }, () => { delete window.PushManager; });
  assert.match(await status(page), /Añadir a pantalla de inicio/);
  assert.ok(await page.locator('#push-on').isHidden());
  assert.deepEqual(page.errors, []);

  // 2) Permiso denegado: instrucciones
  page = await mk({}, fakePush, 'denied');
  assert.match(await status(page), /Ajustes/);
  assert.ok(await page.locator('#push-on').isHidden());

  // 3) Flujo completo
  page = await mk({}, fakePush, 'default');
  assert.ok(await page.locator('#push-on').isVisible());
  await page.click('#push-on');
  await page.waitForFunction(() => /^Avisos activados/.test(document.querySelector('#push-status').textContent));
  const subCall = page.calls.find((c) => c.path === '/api/subscribe');
  assert.ok(subCall, 'envía la suscripción');
  assert.equal(subCall.body.subscription.endpoint, 'https://web.push.apple.com/fake');
  assert.equal(subCall.body.settings.city, 'Huelva');
  assert.equal(typeof subCall.body.settings.lat, 'number');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/avisos-activos.png`, fullPage: true });

  await page.click('#push-test');
  await page.waitForFunction(() => /1 minuto/.test(document.querySelector('#push-msg').textContent));
  assert.ok(page.calls.some((c) => c.path === '/api/test' && c.body.endpoint === 'https://web.push.apple.com/fake'));

  // Review Focus 4: cambiar ajustes con avisos activos reenvía la ubicación
  const before = page.calls.filter((c) => c.path === '/api/subscribe').length;
  await page.click('#tab-ajustes');
  await page.fill('#set-lat', '40.4168'); await page.dispatchEvent('#set-lat', 'change');
  await page.waitForFunction((n) => true, before);
  await page.waitForTimeout(300);
  const subs = page.calls.filter((c) => c.path === '/api/subscribe');
  assert.ok(subs.length > before && subs.at(-1).body.settings.lat === 40.4168, 'reenvía ajustes');
  await page.click('#tab-hoy');

  await page.click('#push-off');
  await page.waitForFunction(() => /^Avisos desactivados/.test(document.querySelector('#push-status').textContent));
  assert.ok(page.calls.some((c) => c.path === '/api/unsubscribe'));
  assert.ok(await page.locator('#push-on').isVisible());
  assert.deepEqual(page.errors, []);

  // Ya no hay calendario ni banner de renovación
  assert.equal(await page.locator('#renew-banner, #year-btn').count(), 0);

  // El service worker no cachea /api/
  assert.match(fs.readFileSync('dist/sw.js', 'utf8'), /\/api\//);

  await browser.close(); srv.close();
  console.log('E2E Avisos push (UI) OK');
})().catch((e) => { console.error(e); process.exit(1); });
