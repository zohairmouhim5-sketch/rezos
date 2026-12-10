// PWA y modo sin conexión: npm run build && node test/e2e/offline.e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const assert = require('node:assert/strict');
const { serve } = require('./helpers.cjs');

(async () => {
  const srv = await serve(path.resolve('dist'));
  const base = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Madrid', locale: 'es-ES' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));

  // Manifest e iconos accesibles
  const man = await (await ctx.request.get(base + 'manifest.webmanifest')).json();
  assert.equal(man.name, 'Rezos'); assert.equal(man.display, 'standalone'); assert.equal(man.lang, 'es');
  assert.equal(man.theme_color, '#04251c');
  for (const ic of man.icons) assert.equal((await ctx.request.get(base + ic.src)).status(), 200, ic.src);
  assert.equal((await ctx.request.get(base + 'icons/apple-touch-icon.png')).status(), 200);
  // iOS a veces busca el icono en la raíz: si no existe, pinta una «R»
  for (const f of ['apple-touch-icon.png', 'apple-touch-icon-precomposed.png', 'favicon.png']) assert.equal((await ctx.request.get(base + f)).status(), 200, f);

  // Primera visita: registra el service worker y deja la app cacheada
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);

  // Review Focus 5: sin conexión la app carga y calcula igual
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#prayer-list li[data-prayer]');
  assert.equal(await page.locator('#prayer-list li[data-prayer]').count(), 6);
  assert.match(await page.textContent('#countdown'), /^\d{2}:\d{2}:\d{2}$/);
  assert.deepEqual(errors, []);

  await browser.close(); srv.close();
  console.log('E2E Offline OK');
})().catch((e) => { console.error(e); process.exit(1); });
