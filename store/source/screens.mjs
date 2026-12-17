const assets = '../../app/assets/images/';
const paths = {
  back: '<path d="m15 5-7 7 7 7"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  list: '<path d="m3 6 1.5 1.5L7 5m3 1h10M3 12l1.5 1.5L7 11m3 1h10M3 18l1.5 1.5L7 17m3 1h10"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9m-8 12a2 2 0 0 0 4 0"/>',
  settings: '<path d="m10 2-.5 3-2 .9L5 4.5 2.5 8l2.2 2v3L2.5 15 5 19l2.5-1.5 2 .9.5 3h4l.5-3 2-.9L19 19l2.5-4-2.2-2v-3l2.2-2L19 4.5l-2.5 1.4-2-.9L14 2z"/><circle cx="12" cy="12" r="3"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const wordmark = '<span class="wordmark">ping<span class="accent">.</span></span>';
const divider = '<div class="divider"></div>';
const tabs = (active) => `<div class="tabs">${[['map', '지도'], ['list', '목록'], ['bell', '알림'], ['settings', '설정']].map(([id, label]) => `<div class="tab ${active === id ? 'active' : ''}">${icon(id)}${label}</div>`).join('')}</div>`;
const header = (title, right = '') => `<div class="header"><h2>${title}</h2><small>${right}</small></div>`;
const check = (label, checked = false) => `<div class="check ${checked ? 'checked' : ''}"><span class="box">${checked ? icon('check') : ''}</span>${label}</div>`;
const button = (label, ghost = false) => `<div class="button ${ghost ? 'ghost' : ''}">${label}</div>`;

const market = {
  name: '하루마트',
  branch: '별빛점',
  distance: '82m',
  items: ['우유', '달걀', '키친타월'],
};
const stationery = {
  name: '모모문구',
  branch: '솔빛점',
  distance: '240m',
  items: ['검정 볼펜', '메모지', '종이 테이프'],
};
const address = '별빛시 구름길 24';

function arrival() {
  return `${header(icon('back'))}
    <div class="content arrival">
      <div class="map mini"><canvas></canvas><i class="native-pin"></i></div>
      <div class="card">
        <div class="spread"><h2>${market.name} ${market.branch}</h2><strong class="accent distance">${market.distance}</strong></div>
        <small class="muted">슈퍼마켓 · ${address}</small>
        ${divider}
        ${market.items.map((item) => check(item)).join('')}
      </div>
      ${button('모두 샀어요')}
      ${button('이 지점은 그만 알리기', true)}
    </div>`;
}

function memoBrand(brand, checkedIndex) {
  return `<div class="spread"><h3>${brand.name}</h3><small class="muted">${brand.branch} <strong class="accent">${brand.distance}</strong></small></div>
    ${brand.items.map((item, index) => check(item, index === checkedIndex)).join('')}`;
}

function memo() {
  return `${header('살 것', '편집')}
    <div class="content memo"><div class="card">
      ${memoBrand(market, -1)}${divider}
      ${memoBrand(stationery, 1)}${divider}
      <div class="summary"><small class="muted">6개 중 1개 샀어요</small></div>
    </div></div>${tabs('list')}`;
}

function pin(name, count, x, y, selected = false) {
  const suffix = selected ? '-on' : '';
  return `<div class="pin ${selected ? 'accent' : ''}" style="left:${x}%;top:${y}%"><img src="${assets}pin-shopping${suffix}@3x.png" alt=""><span>${name} ${count}</span></div>`;
}

function map() {
  return `<div class="mapview">
    <div class="map"><canvas></canvas>
      <i class="me"></i>
      ${pin(market.name, 3, 68, 43, true)}
      ${pin(stationery.name, 2, 25, 26)}
      ${pin(market.name, 3, 32, 50)}
    </div>
    <div class="spread map-top">${wordmark}<span class="chip">살 것 <strong class="accent">5</strong></span><span class="locate">${icon('locate')}</span></div>
    <div class="sheet">
      <div class="handle"></div>
      <div class="spread"><h2>${market.name} ${market.branch}</h2><strong class="accent">${market.distance}</strong></div>
      ${divider}${market.items.map((item) => check(item)).join('')}
      <div class="spread map-address"><small class="muted">슈퍼마켓 · ${address}</small><small>자세히</small></div>
    </div>
  </div>${tabs('map')}`;
}

function settings() {
  return `${header('설정')}
    <div class="content settings">
      <div class="card"><h3>알림 반경</h3>
        <div class="segment"><span class="chosen">100m</span><span>300m</span></div>
        <small class="muted">100m는 매장이 거의 보이는 거리예요.</small>
      </div>
      <div class="card"><h3>같은 브랜드 다시 알림</h3>
        <div class="segment"><span class="chosen">1시간 뒤</span><span>하루 뒤</span></div>
      </div>
      <div class="card"><h3>알림 시간대</h3>
        <div class="spread window"><strong>09:00 – 20:00</strong><small class="muted">닫기</small></div>
        <div class="spread"><span><small class="muted">시작</small><br><b>오전 9시</b></span><span style="text-align:right"><small class="muted">끝</small><br><b>오후 8시</b></span></div>
        <div class="slider"><b></b></div>
        <div class="hours"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>24시</span></div>
      </div>
      <div class="card"><h3>그만 알린 지점</h3><small class="muted">그만 알린 지점이 없어요</small></div>
      <div class="card links">${['약관 및 개인정보 처리방침', '이 브랜드도 추가해 주세요 (요청 보내기)', '문의하기', '내 데이터 모두 지우기'].map((label) => `<div class="spread">${label}<span>›</span></div>`).join('')}</div>
    </div>${tabs('settings')}`;
}

function permissions() {
  return `<div class="content permissions">
      <div>
        <strong class="muted">2 / 4</strong>
        <h2>📍 매장 근처를 지날 때<br>알려 드리려면 위치가 필요해요</h2>
        <p class="muted">앱을 닫아 두어도 알림이 오도록 위치 접근을 <b>항상 허용</b>으로 골라 주세요.</p>
        <div class="info">${icon('locate')}<div><b>위치</b><small class="muted">정확한 위치는 서버로 보내지 않아요.</small></div></div>
        <div class="info">${icon('bell')}<div><b>알림</b><small class="muted">매장 근처에서만, 정한 시간에만 보내요.</small></div></div>
      </div>
      <div>${button('허용하기')}${button('나중에 할게요', true)}</div>
    </div>`;
}

export const scenes = [
  { id: '01-nearby-alert', tone: 'panorama panorama-left', title: '매장 근처를 지나면<br><span class="accent">알려 드려요</span>', caption: '알림을 누르면 살 물건이 바로 보여요.', screen: arrival },
  { id: '02-shopping-list', tone: 'panorama panorama-right', title: '살 물건은<br><span class="accent">매장별로 적어요</span>', caption: '장 보면서 산 물건을 하나씩 체크해요.', screen: memo },
  { id: '03-nearby-stores', tone: 'soft', title: '가까운 지점은<br><span class="accent">지도에서 봐요</span>', caption: '핀을 누르면 그곳에서 살 물건이 보여요.', screen: map },
  { id: '04-alert-hours', tone: 'light', title: '알림 받을 시간을<br>정해요', caption: '정한 시간에만 매장 알림이 와요.', screen: settings },
  { id: '05-privacy', tone: 'hero', title: '정확한 위치는<br><span class="accent">폰 안에서만 써요</span>', caption: '로그인 없이 바로 쓸 수 있어요.', screen: permissions },
];

function status(platform) {
  return `<div class="status"><span>${platform === 'ios' ? '9:41' : '9:30'}</span><i class="notch"></i>
    <svg viewBox="0 0 48 14" aria-hidden="true" fill="currentColor">
      <path d="M1 9h2v3H1zm3-2h2v5H4zm3-2h2v7H7zm3-3h2v10h-2zM16 5a10 10 0 0 1 12 0l-2 2a7 7 0 0 0-8 0zm3 3a5 5 0 0 1 6 0l-3 3z"/>
      <rect x="31" y="3" width="14" height="8" rx="2" fill="none" stroke="currentColor"/><rect x="33" y="5" width="10" height="4" rx="1"/><path d="M46 5h1v4h-1z"/>
    </svg></div>`;
}

export function artwork(scene, platform) {
  const background = scene.tone.startsWith('panorama')
    ? '<div class="panorama-art" aria-hidden="true"><div class="panorama-terrain"></div><div class="panorama-rings"></div><div class="panorama-route"></div></div>'
    : '<div class="rings" aria-hidden="true"></div>';
  return `<main class="campaign ${platform} ${scene.tone}">${background}
    <header class="copy">${wordmark}<h1>${scene.title}</h1><p>${scene.caption}</p></header>
    <div class="device"><div class="display">${status(platform)}${scene.screen()}<div class="homebar"></div></div></div>
  </main>`;
}

export const feature = `<main class="feature"><div class="rings"></div>
  <header>${wordmark}<h1>사고 싶은 게<br><span class="accent">생긴 순간, 핑</span></h1><p>매장 근처에서 장보기 알림</p></header>
  <img src="${assets}icon.png" alt="Ping">
</main>`;

export const creatives = [
  { id: 'header', label: 'Product page header', width: 3840, height: 1646, safe: [1097, 493, 1646, 661] },
  { id: 'search', label: 'Search results', width: 3840, height: 2560, safe: [836, 765, 2168, 1030] },
  { id: 'universal', label: 'Universal', width: 5244, height: 2950, safe: [1921, 660, 1402, 962] },
];


export function creativeArtwork({ safe: [x, y, width, height] }) {
  const scale = Math.min(width / 1600, height / 640);
  const left = x + (width - 1600 * scale) / 2;
  const top = y + (height - 640 * scale) / 2;
  return `<main class="campaign creative">
    <div class="story-stage" style="left:${left}px;top:${top}px;--scale:${scale}">
      <canvas class="story-map" aria-hidden="true"></canvas>
      <div class="story-location">
        <i class="story-radius"></i><i class="story-pulse"></i><i class="story-pulse"></i>
        <img src="${assets}pin-shopping-on@3x.png" alt="">
        <b>하루마트</b>
      </div>
      <div class="story-walker" aria-label="내 위치"></div>
      <article class="story-memo">
        <h1>하루마트</h1>
        <ul>${['우유', '달걀', '키친타월'].map((item) => `<li><i></i><span>${item}</span></li>`).join('')}</ul>
      </article>
      <aside class="story-notification">
        <img src="${assets}icon.png" alt="">
        <div><h2>하루마트 별빛점이 <br>100m 안에 있어요</h2>
        <p>사려던 우유 외 2개, <br>지금 들러볼까요?</p></div>
      </aside>
    </div>
  </main>`;
}

export function creativePreview(keyframes) {
  const preview = ({ width, height, safe: [x, y, w, h] }, src, label) => `<figure>
    <figcaption>${label}</figcaption>
    <div class="creative-preview-image">
      <img src="${src}" width="${width}" height="${height}" alt="">
      <div class="creative-preview-safe" style="left:${x / width * 100}%;top:${y / height * 100}%;width:${w / width * 100}%;height:${h / height * 100}%"></div>
    </div>
  </figure>`;
  return `<main class="creative-preview">
    <h1>App Store creative · Poster safe areas</h1>
    <div class="creative-preview-row">${creatives.map((creative) =>
      preview(creative, `/store/ios/creative-${creative.id}.png`, `${creative.label} · ${creative.width} × ${creative.height}`)).join('')}</div>
    <h2>Product page header · 10-second loop</h2>
    <div class="creative-preview-row">${keyframes.map(({ src, label }) => preview(creatives[0], src, label)).join('')}</div>
  </main>`;
}
