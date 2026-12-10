// Avisos de calendario: npm run build && node test/e2e/alerts.e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('node:assert/strict');
const { serve } = require('./helpers.cjs');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/323788812256/scratchpad/shots';
const NOW = new Date('2026-12-21T09:00:00Z');

(async () => {
  const srv = await serve(path.resolve('dist'));
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const mk = async (coverageDays) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Europe/Madrid', locale: 'es-ES', acceptDownloads: true });
    const page = await ctx.newPage();
    page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
    await page.clock.install({ time: NOW });
    if (coverageDays !== undefined) {
      const until = new Date(NOW.getTime() + coverageDays * 86_400_000).toISOString();
      await page.addInitScript((u) => localStorage.setItem('rezos.coverageUntil', u), until);
    }
    await page.goto(url);
    return page;
  };
  const read = async (download) => fs.readFileSync(await download.path(), 'utf8');

  // Sin avisos todavía: banner visible con llamada a la acción
  let page = await mk();
  assert.ok(await page.locator('#renew-banner:not([hidden])').count() === 1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/hoy-aviso.png`, fullPage: true });

  // Aviso de prueba (+2 min)
  let [dl] = await Promise.all([page.waitForEvent('download'), page.click('#test-btn')]);
  assert.equal(dl.suggestedFilename(), 'rezos-prueba.ics');
  let text = await read(dl);
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, 1);
  const m = text.match(/DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/);
  const start = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  const diff = (start - NOW) / 1000;
  assert.ok(diff >= 110 && diff <= 140, `+${diff}s`);

  // 12 meses: 1826 eventos, CRLF, cobertura guardada, banner oculto
  [dl] = await Promise.all([page.waitForEvent('download'), page.click('#year-btn')]);
  assert.equal(dl.suggestedFilename(), 'rezos-12-meses.ics');
  text = await read(dl);
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, 1826);
  assert.ok(!/(^|[^\r])\n/.test(text));
  // Descargar NO da los avisos por activos: hay que confirmar que se añadieron al calendario
  assert.ok(await page.evaluate(() => !localStorage.getItem('rezos.coverageUntil')), 'sin confirmar no hay cobertura');
  assert.ok(await page.locator('#confirm-box:not([hidden])').count() === 1);
  assert.ok(await page.locator('#renew-banner:not([hidden])').count() === 1);
  await page.click('#confirm-btn');
  assert.ok(await page.evaluate(() => !!localStorage.getItem('rezos.coverageUntil')));
  assert.ok(await page.locator('#confirm-box[hidden]').count() === 1);
  assert.ok(await page.locator('#renew-banner[hidden]').count() === 1);
  assert.match(await page.textContent('#coverage-text'), /hasta/i);
  await page.click('#tab-hoy');
  await page.screenshot({ path: `${SHOTS}/hoy-avisos-ok.png`, fullPage: true });

  // Cambiar la ubicación invalida los avisos y vuelve el banner
  await page.click('#tab-ajustes');
  await page.fill('#set-lat', '40.4168'); await page.dispatchEvent('#set-lat', 'change');
  await page.click('#tab-hoy');
  assert.ok(await page.locator('#renew-banner:not([hidden])').count() === 1);
  assert.deepEqual(page.errors, []);

  // Faltan 10 días → banner de renovación; faltan 30 → oculto; caducado → banner
  page = await mk(10);
  assert.ok(await page.locator('#renew-banner:not([hidden])').count() === 1);
  assert.match(await page.textContent('#renew-text'), /se acaban/i);
  page = await mk(30);
  assert.ok(await page.locator('#renew-banner[hidden]').count() === 1);
  page = await mk(-2);
  assert.match(await page.textContent('#renew-text'), /caducado/i);

  await browser.close(); srv.close();
  console.log('E2E Avisos OK');
})().catch((e) => { console.error(e); process.exit(1); });
