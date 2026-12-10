// Brújula: npm run build && node test/e2e/qibla.e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const assert = require('node:assert/strict');
const { serve } = require('./helpers.cjs');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/323788812256/scratchpad/shots';

const fire = (page, init) => page.evaluate((i) => {
  const ev = new Event(i.type); Object.assign(ev, i.props); window.dispatchEvent(ev);
}, init);

(async () => {
  const srv = await serve(path.resolve('dist'));
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const mk = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Europe/Madrid', locale: 'es-ES' });
    const page = await ctx.newPage();
    page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
    return page;
  };

  // 1) Con sensor (deviceorientationabsolute)
  const noPermissionApi = () => { try { delete window.DeviceOrientationEvent.requestPermission; } catch {} };
  let page = await mk();
  await page.addInitScript(noPermissionApi);
  await page.goto(url);
  await page.click('#tab-qibla');
  assert.match(await page.textContent('#qibla-deg'), /Qibla: 9\d°|Qibla: 10\d°/);
  await page.click('#compass-btn');
  const target = await page.evaluate(() => Number(document.querySelector('#compass').dataset.target));
  const alphaFor = (h) => (360 - h) % 360;
  for (let i = 0; i < 40; i++) await fire(page, { type: 'deviceorientationabsolute', props: { alpha: alphaFor(target), absolute: true } });
  await page.waitForTimeout(100); // dibujo en el siguiente fotograma
  assert.ok(await page.locator('#compass.aligned').count() === 1, 'alineado');
  // 50 lecturas del sensor en el mismo instante → como mucho 2 dibujos (uno por fotograma)
  const draws = await page.evaluate(async (t) => {
    const needle = document.querySelector('#needle');
    let n = 0;
    const mo = new MutationObserver((ms) => { n += ms.length; });
    mo.observe(needle, { attributes: true, attributeFilter: ['style'] });
    for (let i = 0; i < 50; i++) { const ev = new Event('deviceorientationabsolute'); Object.assign(ev, { alpha: (360 - (t + (i % 2 ? 1 : -1))) % 360, absolute: true }); window.dispatchEvent(ev); }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    mo.disconnect();
    return n;
  }, target);
  assert.ok(draws <= 2, `dibujos: ${draws}`);

  // Temblor de la mano (±6° alrededor de la qibla): el brillo no parpadea y la flecha casi no se mueve
  const samples = [];
  for (let i = 0; i < 60; i++) {
    await fire(page, { type: 'deviceorientationabsolute', props: { alpha: alphaFor(target + (i % 2 ? 6 : -6)), absolute: true } });
    if (i >= 20 && i % 5 === 4) { await page.waitForTimeout(20); samples.push(await page.evaluate(() => [document.querySelector('#compass').classList.contains('aligned'), parseFloat(document.querySelector('#needle').style.transform.match(/-?[\d.]+/)[0])])); }
  }
  assert.ok(samples.every(([al]) => al), 'sigue alineado con el temblor');
  const angles = samples.map(([, a]) => a);
  assert.ok(Math.max(...angles) - Math.min(...angles) < 1.5, `la flecha se mueve ${Math.max(...angles) - Math.min(...angles)}°`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/qibla-aligned.png` });
  for (let i = 0; i < 150; i++) await fire(page, { type: 'deviceorientationabsolute', props: { alpha: alphaFor(200), absolute: true } });
  await page.waitForTimeout(100);
  assert.ok(await page.locator('#compass.aligned').count() === 0, 'ya no alineado');
  const rot = await page.evaluate(() => document.querySelector('#needle').style.transform);
  const delta = ((((target - 200) % 360) + 540) % 360) - 180;
  const shown = parseFloat(rot.match(/rotate\((-?[\d.]+)deg\)/)[1]);
  assert.ok(Math.abs(((((shown - delta) % 360) + 540) % 360) - 180) < 2, `needle ${rot} vs ${delta}`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/qibla-off.png` });
  assert.deepEqual(page.errors, []);

  // 2) Sin sensor (Review Focus 3): tras 2 s sin eventos, mensaje claro
  page = await mk();
  await page.addInitScript(noPermissionApi);
  await page.goto(url); await page.click('#tab-qibla'); await page.click('#compass-btn');
  await page.waitForFunction(() => /no tiene brújula/i.test(document.querySelector('#qibla-status').textContent), null, { timeout: 5000 });
  assert.deepEqual(page.errors, []);

  // 3) iOS con permiso denegado
  page = await mk();
  await page.addInitScript(() => { window.DeviceOrientationEvent = window.DeviceOrientationEvent || function () {}; window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('denied'); });
  await page.goto(url); await page.click('#tab-qibla'); await page.click('#compass-btn');
  await page.waitForFunction(() => /Movimiento y orientación/.test(document.querySelector('#qibla-status').textContent));
  assert.deepEqual(page.errors, []);

  // 4) iOS con permiso concedido y heading webkit
  page = await mk();
  await page.addInitScript(() => { window.DeviceOrientationEvent = window.DeviceOrientationEvent || function () {}; window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted'); });
  await page.goto(url); await page.click('#tab-qibla'); await page.click('#compass-btn');
  const t2 = await page.evaluate(() => Number(document.querySelector('#compass').dataset.target));
  for (let i = 0; i < 5; i++) await fire(page, { type: 'deviceorientation', props: { webkitCompassHeading: t2, webkitCompassAccuracy: 5 } });
  await page.waitForTimeout(100);
  assert.ok(await page.locator('#compass.aligned').count() === 1);
  assert.deepEqual(page.errors, []);

  await browser.close(); srv.close();
  console.log('E2E Qibla OK');
})().catch((e) => { console.error(e); process.exit(1); });
