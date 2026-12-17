import { spawn } from 'node:child_process';
import { rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { finished } from 'node:stream/promises';
import sharp from 'sharp';
import { creativeArtwork, creativePreview, creatives } from './screens.mjs';
import { checkSize, launchBrowser, openPage, preparePage, store } from './render.mjs';

const storyScript = fileURLToPath(new URL('./story.js', import.meta.url));
const fps = 30;
const frameCount = 10 * fps;
const posterFrame = 268;
const keyframes = [
  [25, 'Written'],
  [94, 'Forgotten'],
  [146, 'Walking'],
  [184, 'Ping'],
  [224, 'Reminder'],
  [posterFrame, 'Remembered'],
];

const output = (id, extension) => resolve(store, 'ios', `creative-${id}.${extension}`);
const captureOptions = { animations: 'disabled', scale: 'device' };

async function openStory(browser, creative) {
  const page = await openPage(browser, creative.width, creative.height, 1);
  await preparePage(page, creativeArtwork(creative));
  await page.addScriptTag({ path: storyScript });
  return page;
}

async function seek(page, frame) {
  return page.evaluate((time) => window.setStoryTime(time), frame / fps);
}

async function verifySafeArea(page, creative) {
  await page.evaluate(({ safe: [x, y, width, height], fps, first, end }) => {
    const memo = document.querySelector('.story-memo');
    const notification = document.querySelector('.story-notification');
    const mapMarkers = [...document.querySelectorAll(
      '.story-location img, .story-location b, .story-walker, .story-radius, .story-pulse',
    )];
    const overlaps = (a, b) => a.left < b.right && a.right > b.left &&
      a.top < b.bottom && a.bottom > b.top;
    for (let frame = first; frame < end; frame += 1) {
      window.setStoryTime(frame / fps);
      const visible = [memo, notification, ...mapMarkers]
        .filter((element) => Number(getComputedStyle(element).opacity) > 0);
      for (const element of visible) {
        const box = element.getBoundingClientRect();
        if (box.left < x || box.top < y || box.right > x + width || box.bottom > y + height ||
            element.scrollWidth > element.clientWidth + 1) {
          throw new Error(`Creative layout overflows at frame ${frame}: ${element.outerHTML.slice(0, 100)}`);
        }
      }
      const cards = [memo, notification].filter((element) => visible.includes(element));
      for (const card of cards) {
        const covered = visible.find((element) => element !== card &&
          overlaps(card.getBoundingClientRect(), element.getBoundingClientRect()));
        if (covered) throw new Error(`Creative layout overlaps at frame ${frame}: ${covered.outerHTML.slice(0, 100)}`);
      }
    }
  }, {
    safe: creative.safe,
    fps,
    first: creative.id === 'universal' ? posterFrame : 0,
    end: creative.id === 'universal' ? posterFrame + 1 : frameCount,
  });
}

export async function renderCreativeStills(browser) {
  const previewFrames = [];
  for (const creative of creatives) {
    const page = await openStory(browser, creative);
    try {
      await verifySafeArea(page, creative);
      await seek(page, posterFrame);
      const poster = await page.screenshot(captureOptions);
      const file = output(creative.id, 'png');
      await sharp(poster).removeAlpha().png().toFile(file);
      await checkSize(file, creative.width, creative.height, { opaque: true });
      console.log(`Rendered ${creative.id} poster (${creative.width}×${creative.height})`);
      if (creative.id === 'header') {
        for (const [frame, label] of keyframes) {
          await seek(page, frame);
          const pixels = frame === posterFrame ? poster : await page.screenshot(captureOptions);
          const thumbnail = await sharp(pixels).resize(600).png().toBuffer();
          previewFrames.push({
            src: `data:image/png;base64,${thumbnail.toString('base64')}`,
            label: `${(frame / fps).toFixed(2)} s · ${label}`,
          });
        }
      }
    } finally {
      await page.context().close();
    }
  }
  const width = 1600;
  const height = 1040;
  const page = await openPage(browser, width, height, 1);
  try {
    await preparePage(page, creativePreview(previewFrames));
    if (await page.locator('main').evaluate((main) => main.scrollHeight > innerHeight)) {
      throw new Error('Creative preview is clipped');
    }
    const file = output('safe-area-preview', 'png');
    await sharp(await page.screenshot(captureOptions)).removeAlpha().png().toFile(file);
    await checkSize(file, width, height, { opaque: true });
    console.log('Rendered poster and keyframe preview');
  } finally {
    await page.context().close();
  }
}

async function encodeVideo(browser, creative) {
  const page = await openStory(browser, creative);
  const file = output(creative.id, 'mp4');
  const partial = output(creative.id, `${process.pid}.partial.mp4`);
  const ffmpeg = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', 'pipe:0',
    '-an', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-preset', 'fast', '-crf', '16', '-maxrate', '20M', '-bufsize', '40M',
    '-movflags', '+faststart', partial,
  ], { stdio: ['pipe', 'ignore', 'inherit'] });
  // Capture errors immediately even if the renderer is still producing a frame.
  const encoded = new Promise((resolve, reject) => {
    ffmpeg.once('error', reject);
    ffmpeg.once('close', (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`)));
  });
  encoded.catch(() => {});
  const inputFinished = finished(ffmpeg.stdin);
  inputFinished.catch(() => {});
  try {
    const opening = await seek(page, 0);
    const first = await page.screenshot(captureOptions);
    await seek(page, frameCount - 1);
    const last = await page.screenshot(captureOptions);
    if (!first.equals(last)) throw new Error(`${creative.id} source frames differ at the loop seam`);
    console.log(`${creative.id}: first and last source frames match byte for byte`);

    for (let frame = 0; frame < frameCount; frame += 1) {
      const state = await seek(page, frame);
      const pixels = state === opening ? first : await page.screenshot(captureOptions);
      await new Promise((resolve, reject) => ffmpeg.stdin.write(pixels, (error) => error ? reject(error) : resolve()));
      if ((frame + 1) % 60 === 0) console.log(`${creative.id}: ${frame + 1}/${frameCount} frames`);
    }
    ffmpeg.stdin.end();
    await inputFinished;
    await encoded;
    await rename(partial, file);
    console.log(`Encoded ${file}`);
  } finally {
    ffmpeg.stdin.destroy();
    if (ffmpeg.exitCode === null) ffmpeg.kill();
    await encoded.catch(() => {});
    await page.context().close();
    await rm(partial, { force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const browser = await launchBrowser();
  try {
    await renderCreativeStills(browser);
    if (!process.argv.includes('--stills')) {
      for (const creative of creatives.filter(({ id }) => id !== 'universal')) {
        await encodeVideo(browser, creative);
      }
    }
  } finally {
    await browser.close();
  }
}
