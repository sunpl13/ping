import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { checkSize, openPage, preparePage, store } from './render.mjs';
import { artwork, scenes } from './screens.mjs';

const sliceWidth = 440;
const height = 956;
const scale = 3;
const headlines = [
  ['잊고 지나칠 뻔한 우유는', '마트 100m 앞에서 알림으로'],
  ['한 번 적어 둔 메모는', '어느 지점에서든 알림으로'],
  ['가는 길에 들를 매장은', '지도에서 바로'],
  ['알림은', '장 볼 수 있는 시간과 거리에서만'],
];
const panels = scenes.slice(0, headlines.length);
const width = sliceWidth * panels.length;
const pixelWidth = sliceWidth * scale;
const pixelHeight = height * scale;
const output = resolve(store, 'ios');
const phonePositions = [[278, -10], [226, -2], [300, -10], [229, 0]];
const pulses = [[440, 826], [880, 858], [1320, 822]];

function landscape() {
  const destination = 1688;
  const route = `M-20 890 C157 890 290 826 440 826 S728 858 880 858 S1160 822 1320 822 S1518 874 ${destination} 827`;
  const rings = pulses.map(([x, y], index) => {
    const mainPulse = index === 2;
    return `<g transform="translate(${x} ${y})">
      <circle r="174" fill="#c8f25a" fill-opacity="${mainPulse ? '.13' : '.06'}"/>
      <g fill="none" stroke="#c8f25a">
        <circle r="174" stroke-width="2" opacity="${mainPulse ? '.55' : '.25'}"/>
        <circle r="129" stroke-width="${mainPulse ? '5' : '2'}" opacity="${mainPulse ? '.83' : '.42'}"/>
        <circle r="84" stroke-width="${mainPulse ? '4' : '2'}" opacity="${mainPulse ? '.92' : '.56'}"/>
      </g>
    </g>`;
  }).join('');
  const walkers = [
    [104, '.86'], [646, '.44'], [1052, '.80'], [1475, '1'],
  ].map(([x, opacity]) => `<g data-walker="${x}" opacity="${opacity}">
    <circle r="19" fill="#8bd5ff" fill-opacity=".24"/>
    <circle r="8" fill="#8bd5ff" stroke="#effaff" stroke-width="2.5"/>
  </g>`).join('');
  return `<div class="panorama-land" aria-hidden="true">
    <svg viewBox="0 0 ${width} ${height}">
      <defs>
        <pattern id="blocks" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1" fill="#c8f25a" opacity=".16"/>
        </pattern>
        <path id="terrain" d="M0 728 Q194 735 347 555 T693 636 T1031 642 T1351 552 Q1495 592 1760 640 V956 H0Z"/>
      </defs>
      <use href="#terrain" fill="#222c20"/>
      <use href="#terrain" fill="url(#blocks)"/>
      <path d="M0 821 C265 820 328 754 504 755 S745 804 924 807 S1179 731 1360 758 S1590 808 1760 768"
        fill="none" stroke="#728958" stroke-width="2" opacity=".36"/>
      ${rings}
      <path d="${route}" fill="none" stroke="#111418" stroke-width="15" opacity=".72"/>
      <path id="walking-route" d="${route}" fill="none" stroke="#c8f25a" stroke-width="5"/>
      ${walkers}
      <g data-walker="${destination}">
        <circle r="17" fill="#c8f25a"/>
        <path d="m-6 0 4 4 8-9" fill="none" stroke="#111418" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </svg>
  </div>`;
}

const markup = `<link rel="stylesheet" href="panorama.css">
  <main class="store-panorama ios" style="--slice-width:${sliceWidth}px">
    ${landscape()}
    ${panels.map((scene, index) => {
      const [x, tilt] = phonePositions[index];
      const [first, second] = headlines[index];
      const panel = artwork(scene, 'ios').replace(
        `<h1>${scene.title}</h1><p>${scene.caption}</p>`,
        `<h1><span class="headline-line">${first}</span><span class="headline-line accent">${second}</span></h1>`,
      );
      return `<section class="panorama-panel" style="--offset:${index * sliceWidth}px;--phone-x:${x}px;--tilt:${tilt}deg">
        ${panel}
      </section>`;
    }).join('')}
  </main>`;

export async function renderPanorama(browser) {
  await mkdir(output, { recursive: true });
  const page = await openPage(browser, width, height, scale);
  await preparePage(page, markup);
  const margins = await page.evaluate(() => {
    const route = document.querySelector('#walking-route');
    for (const marker of document.querySelectorAll('[data-walker]')) {
      const targetX = Number(marker.dataset.walker);
      let start = 0;
      let end = route.getTotalLength();
      // The route always moves right, so distance along it can be searched by x.
      for (let step = 0; step < 24; step++) {
        const middle = (start + end) / 2;
        if (route.getPointAtLength(middle).x < targetX) start = middle;
        else end = middle;
      }
      const point = route.getPointAtLength((start + end) / 2);
      marker.setAttribute('transform', `translate(${point.x} ${point.y})`);
    }
    return Array.from(document.querySelectorAll('.panorama-panel'), (section) => {
      let margin = Infinity;
      const slice = section.getBoundingClientRect();
      for (const element of section.querySelectorAll('.copy > .wordmark, .headline-line')) {
        const range = document.createRange();
        range.selectNodeContents(element);
        const line = range.getBoundingClientRect();
        margin = Math.min(margin, line.left - slice.left, slice.right - line.right);
      }
      if (margin < 23) throw new Error('Panorama copy has less than 23px of side margin');
      return margin.toFixed(1);
    });
  });
  console.log(`  Minimum copy side margins (CSS px): ${margins.join(', ')}`);
  const pixels = await page.screenshot({ animations: 'disabled', scale: 'device' });
  await page.context().close();

  const files = [];
  for (const [index, scene] of panels.entries()) {
    const file = resolve(output, `${scene.id}.png`);
    await sharp(pixels).extract({ left: index * pixelWidth, top: 0, width: pixelWidth, height: pixelHeight })
      .removeAlpha().png().toFile(file);
    await checkSize(file, pixelWidth, pixelHeight, { opaque: true });
    files.push(file);
    console.log(`  ${file.slice(store.length + 1)}  ${pixelWidth}×${pixelHeight} RGB`);
  }
  return files;
}
