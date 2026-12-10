// Genera los iconos PNG desde un SVG con Chromium (Playwright global). Uso: npm run icons
const { chromium } = require('playwright');
const fs = require('fs');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f7a5a"/><stop offset="1" stop-color="#04251c"/></linearGradient>
    <mask id="m"><rect width="512" height="512" fill="#fff"/><circle cx="296" cy="230" r="112" fill="#000"/></mask>
  </defs>
  <rect width="512" height="512" fill="url(#g)"/>
  <circle cx="240" cy="256" r="124" fill="#a7f3d0" mask="url(#m)"/>
  <path d="M338 170l10 24 24 10-24 10-10 24-10-24-24-10 24-10z" fill="#fbbf24"/>
</svg>`;

(async () => {
  const browser = await chromium.launch();
  for (const [file, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;background:#04251c}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({ path: `public/icons/${file}`, omitBackground: false });
    await page.close();
  }
  await browser.close();
  console.log('icons ok');
})();
