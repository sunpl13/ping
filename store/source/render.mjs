import { mkdir, readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { artwork, feature, scenes } from './screens.mjs';

const source = dirname(fileURLToPath(import.meta.url));
export const store = resolve(source, '..');
const origin = 'http://ping-artwork.test';
const appImages = resolve(store, '../app/assets/images');
const platforms = [
  { id: 'ios', width: 440, height: 956, scale: 3 },
  { id: 'android', width: 450, height: 800, scale: 2.4 },
];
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
    const { renderCreativeStills } = await import('./render-video.mjs');
    await renderCreativeStills(browser);
  } finally {
    await browser.close();
  }
}

async function renderScreenshots(browser) {
  const files = [];
  for (const platform of platforms) {
    await mkdir(resolve(store, platform.id), { recursive: true });
    const page = await openPage(browser, platform.width, platform.height, platform.scale);
    for (const scene of scenes) {
      const file = resolve(store, platform.id, `${scene.id}.png`);
      await render(page, artwork(scene, platform.id), file,
        Math.round(platform.width * platform.scale), Math.round(platform.height * platform.scale));
      files.push(file);
    }
    await page.context().close();
  }

  const graphic = resolve(store, 'android/feature-graphic.png');
  const page = await openPage(browser, 1024, 500, 1);
  await render(page, feature, graphic, 1024, 500);
  const appIcon = resolve(store, 'android/app-icon.png');
  await sharp(resolve(appImages, 'icon.png')).resize(512, 512).ensureAlpha().png().toFile(appIcon);
  await checkSize(appIcon, 512, 512);
  if ((await sharp(appIcon).metadata()).size > 1024 * 1024) throw new Error('Play icon exceeds 1 MB');
  await contactSheet(browser, files, graphic, appIcon);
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

async function render(page, markup, file, width, height) {
  await preparePage(page, markup);
  const pixels = await page.screenshot({ animations: 'disabled', scale: 'device' });
  await sharp(pixels).removeAlpha().png().toFile(file);
  await checkSize(file, width, height, { opaque: true });
}

export async function checkSize(file, width, height, { opaque = false } = {}) {
  const metadata = await sharp(file).metadata();
  if (metadata.width !== width || metadata.height !== height || metadata.format !== 'png') {
    throw new Error(`Unexpected PNG dimensions for ${file}`);
  }
  if (opaque && metadata.hasAlpha) throw new Error(`Unexpected alpha channel in ${file}`);
}

async function contactSheet(browser, screens, graphic, appIcon) {
  const width = 1500;
  const height = 1660;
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
      .preview-pair{display:flex;outline:1px solid #343b43}
      .preview-pair img{outline:none!important}
    </style>
    ${row('App Store · iPhone 6.9″', screens.slice(0, 5))}
    ${row('Google Play · Phone', screens.slice(5))}
    <section><h2>Google Play · Feature graphic &amp; app icon</h2>
    <div style="display:flex;gap:30px;align-items:center">${image(graphic, 880)}${image(appIcon, 200)}</div></section>
  </main>`;
  await render(page, markup, resolve(store, 'contact-sheet.png'), width, height);
  await page.context().close();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
