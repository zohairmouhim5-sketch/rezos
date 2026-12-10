// Verificación visual/funcional con Chromium. Uso: npm run build && node test/e2e/ui.e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const { serve } = require('./helpers.cjs');
const assert = require('node:assert/strict');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/323788812256/scratchpad/shots';

(async () => {
  const srv = await serve(path.resolve('dist'));
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Europe/Madrid', locale: 'es-ES' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2026-12-21T09:00:00Z') });
  await page.goto(url);
  await page.waitForSelector('#next-name:not(:empty)');

  // Hoy: a las 10:00 locales el próximo rezo es Dhuhr
  assert.equal(await page.textContent('#next-name'), 'Dhuhr');
  assert.equal(await page.locator('#prayer-list li[data-prayer]').count(), 6);
  assert.match(await page.textContent('#countdown'), /^\d{2}:\d{2}:\d{2}$/);
  assert.ok(await page.locator('#prayer-list li[data-prayer="dhuhr"].next').count() === 1);
  await page.screenshot({ path: `${SHOTS}/hoy.png` });

  // Review Focus 1: pasado el Isha, el próximo es el Fajr de mañana
  await page.clock.setFixedTime(new Date('2026-12-21T22:30:00Z'));
  await page.clock.runFor(2000);
  assert.equal(await page.textContent('#next-name'), 'Fajr');
  assert.match(await page.textContent('#countdown'), /^\d{2}:\d{2}:\d{2}$/);

  // Ajustes: cambiar la longitud recalcula la lista
  await page.clock.setFixedTime(new Date('2026-12-21T09:00:00Z'));
  await page.click('#tab-ajustes');
  assert.ok(await page.locator('#view-ajustes.active').count() === 1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/ajustes.png` });
  await page.click('#tab-hoy');
  const before = await page.textContent('#prayer-list li[data-prayer="dhuhr"] .t');
  await page.click('#tab-ajustes');
  await page.fill('#set-lon', '-3.7038'); await page.fill('#set-lat', '40.4168'); await page.dispatchEvent('#set-lon', 'change');
  await page.click('#tab-hoy');
  const after = await page.textContent('#prayer-list li[data-prayer="dhuhr"] .t');
  assert.notEqual(before, after, 'cambiar ubicación debe cambiar la hora');

  // latitud inválida muestra error y no rompe
  await page.click('#tab-ajustes'); await page.fill('#set-lat', '999'); await page.dispatchEvent('#set-lat', 'change');
  assert.ok(await page.locator('#settings-error:not([hidden])').count() === 1);

  // Cada pestaña ocupa al menos toda la pantalla: si la página es más corta, iOS (app instalada) sube la barra inferior
  for (const tab of ['hoy', 'qibla', 'ajustes']) {
    await page.click(`#tab-${tab}`);
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => ({ doc: document.querySelector('main').getBoundingClientRect().height, vh: window.innerHeight, barBottom: document.querySelector('.tabbar').getBoundingClientRect().bottom }));
    assert.ok(m.doc >= m.vh, `${tab}: página de ${m.doc}px más corta que la pantalla (${m.vh}px)`);
    assert.equal(Math.round(m.barBottom), m.vh, `${tab}: la barra no está pegada abajo`);
  }

  assert.deepEqual(errors, []);
  await browser.close(); srv.close();
  console.log('E2E Hoy/Ajustes OK');
})().catch((e) => { console.error(e); process.exit(1); });
