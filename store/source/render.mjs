import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { scenes } from './screens.mjs';

const source = dirname(fileURLToPath(import.meta.url));
export const store = resolve(source, '..');
const origin = 'http://ping-artwork.test';
const mime = { '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.ttf': 'font/ttf' };

export function launchBrowser() {
  return chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {});
}

async function main() {
  const browser = await launchBrowser();
  try {
    await renderScreenshots(browser);
  } finally {
    await browser.close();
  }
}

async function renderScreenshots(browser) {
  const { renderPanorama } = await import('./render-panorama.mjs');
  const iosFiles = await renderPanorama(browser);

  const androidFiles = scenes.map(({ id }) => resolve(store, 'android', `${id}.png`));
  const graphic = resolve(store, 'android/feature-graphic.png');
  const appIcon = resolve(store, 'android/app-icon.png');
  await contactSheet(browser, iosFiles, androidFiles, graphic, appIcon);
}

export async function openPage(browser, width, height, deviceScaleFactor) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.route(`${origin}/**`, async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/store/source/index.html') {
      await route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ko"><meta charset="utf-8"><link rel="stylesheet" href="layout.css"><body></body></html>' });
      return;
    }
    const file = resolve(store, '..', `.${pathname}`);
    await route.fulfill({ contentType: mime[extname(file)], body: await readFile(file) });
  });
  await page.goto(`${origin}/store/source/index.html`);
  return page;
}

export async function preparePage(page, markup) {
  await page.locator('body').evaluate((body, html) => { body.innerHTML = html; }, markup);
  await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('400 15px Noto', '매장'),
      document.fonts.load('700 47px Noto', '매장'),
      document.fonts.load('700 20px Space', '82m'),
      ...Array.from(document.images, (image) => image.decode()),
    ]);
  });
  await page.addScriptTag({ path: resolve(source, 'maps.js') });
  await page.evaluate(() => {
    for (const element of document.querySelectorAll('.copy, .content')) {
      if (element.scrollWidth > element.clientWidth + 1) throw new Error('Horizontal overflow');
    }
  });
}

export async function checkSize(file, width, height, { opaque = false } = {}) {
  const metadata = await sharp(file).metadata();
  if (metadata.width !== width || metadata.height !== height || metadata.format !== 'png') {
    throw new Error(`Unexpected PNG dimensions for ${file}`);
  }
  if (opaque && metadata.hasAlpha) throw new Error(`Unexpected alpha channel in ${file}`);
}

async function contactSheet(browser, iosFiles, androidFiles, graphic, appIcon) {
  const width = 1500;
  const height = 1900;
  const page = await openPage(browser, width, height, 1);
  const image = (path, width) => `<img src="/store/${path.slice(store.length + 1)}" width="${width}" style="outline:1px solid #343b43" alt="">`;
  const row = (label, paths) => `<section><h2>${label}</h2><div class="preview-row">
    <div class="preview-pair">${paths.slice(0, 2).map((path) => image(path, 248)).join('')}</div>
    ${paths.slice(2).map((path) => image(path, 248)).join('')}
  </div></section>`;
  const markup = `<main style="padding:25px 58px">
    <h1 style="font:700 30px Space">Ping <span class="accent">/</span> Store artwork</h1>
    <style>
      section{margin-top:20px}section h2{font:700 18px Space;color:var(--sub);margin-bottom:10px}
      .preview-row{display:flex;align-items:flex-start;justify-content:space-between}
      .preview-pair{display:flex;width:fit-content;outline:1px solid #343b43}
      .preview-pair img{display:block;flex:none;outline:none!important}
    </style>
    <section><h2>App Store · iPhone 6.9″</h2><div class="preview-pair">
      ${iosFiles.map((path) => image(path, 346)).join('')}
    </div></section>
    ${row('Google Play · Phone', androidFiles)}
    <section><h2>Google Play · Feature graphic &amp; app icon</h2>
    <div style="display:flex;gap:30px;align-items:center">${image(graphic, 880)}${image(appIcon, 200)}</div></section>
  </main>`;
  await preparePage(page, markup);
  const fits = await page.locator('main').evaluate((main) =>
    main.scrollWidth <= window.innerWidth && main.getBoundingClientRect().bottom <= window.innerHeight);
  if (!fits) throw new Error('Contact sheet exceeds its viewport');
  const file = resolve(store, 'contact-sheet.png');
  const pixels = await page.screenshot({ animations: 'disabled', scale: 'device' });
  await sharp(pixels).removeAlpha().png().toFile(file);
  await checkSize(file, width, height, { opaque: true });
  await page.context().close();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
