import { expect, FAR, PLACES, test } from '../support/fixtures';

const DAISO = { name: '다이소', items: ['건전지', '수세미'] };
const OLIVE = { name: '올리브영', items: ['선크림'] };

test.describe('지도 탭', () => {
  test('등록한 것이 없으면 안내와 "사야 할 것 적기" 버튼을 보여 준다', async ({ app }) => {
    await app.open();
    await expect(app.text('사야 할 것을 적어 두면, 근처를 지날 때 알려 드릴게요')).toBeVisible();
    await expect(app.button('살 것 0개')).toBeVisible();
    await expect(app.button('사야 할 것 추가')).toHaveCount(0);
  });

  test('등록한 브랜드의 주변 지점을 핀으로 보여 주고, 서버에는 위치 대신 셀과 브랜드만 보낸다', async ({
    app,
    server,
  }) => {
    await app.open({ brands: [DAISO, OLIVE] });
    await expect(app.pin(PLACES.daiso.name)).toBeVisible();
    await expect(app.pin(PLACES.olive.name)).toBeVisible();
    const sent = server.callsOf('nearby-places').at(-1)!;
    expect(Object.keys(sent).sort()).toEqual(['brands', 'cell']);
    expect(sent.brands).toEqual(expect.arrayContaining(['다이소', '올리브영']));
    await expect(app.button('사야 할 것 추가')).toBeVisible();
  });

  test('남은 품목 수를 "살 것 N개"로 보여 주고, 누르면 목록 탭으로 간다', async ({ app, page }) => {
    await app.open({ brands: [DAISO, OLIVE] });
    const chip = app.button('살 것 3개');
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(page).toHaveURL(/\/list$/);
    await expect(app.heading('살 것')).toBeVisible();
  });

  test('같은 건물(25m 안)의 여러 브랜드 지점은 핀 하나로 묶는다', async ({ app, server }) => {
    server.places = [PLACES.daiso, { ...PLACES.olive, lat: PLACES.daiso.lat, lng: PLACES.daiso.lng }];
    await app.open({ brands: [DAISO, OLIVE] });
    await expect(app.pin('다이소·올리브영 3')).toBeVisible();
    await app.pin('다이소·올리브영 3').click();
    const sheet = app.page.getByTestId('bottom-sheet');
    await expect(sheet.getByText('다이소 · 올리브영')).toBeVisible();
    await expect(sheet.getByRole('checkbox', { name: '선크림' })).toBeVisible();
    await expect(sheet.getByRole('checkbox', { name: '건전지' })).toBeVisible();
  });

  test('핀을 누르면 시트에 지점 이름·거리·품목이 나오고, 지도 빈 곳을 누르면 닫힌다', async ({ app, page }) => {
    await app.open({ brands: [DAISO] });
    await app.pin(PLACES.daiso.name).click();
    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toHaveAttribute('aria-label', '시트 접힘');
    await expect(sheet.getByText(PLACES.daiso.name)).toBeVisible();
    await expect(sheet.getByText('80m')).toBeVisible();
    await expect(sheet.getByRole('checkbox', { name: '건전지' })).toBeVisible();
    await expect(sheet.getByText('생활용품점 · 서울 중구 가상대로 1')).toBeVisible();
    // 시트가 열려 있으면 + 버튼은 숨긴다
    await expect(app.button('사야 할 것 추가')).toHaveCount(0);
    await app.tapMapEmpty();
    await expect(sheet).toHaveCount(0);
    await expect(app.button('사야 할 것 추가')).toBeVisible();
  });

  test('시트의 자세히를 누르면 주소·전화번호·네이버 지도 링크가 나오고 복사할 수 있다', async ({ app, page }) => {
    await app.open({ brands: [DAISO] });
    await app.pin(PLACES.daiso.name).click();
    await app.button(/자세히$/).click();
    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toHaveAttribute('aria-label', '시트 펼침');
    await expect(sheet.getByText('도로명 주소')).toBeVisible();
    await sheet.getByRole('button', { name: '도로명 주소 복사' }).click();
    await expect(app.toast('주소를 복사했어요')).toBeVisible();
    expect(await page.evaluate(() => window.__ping.clipboard)).toBe(PLACES.daiso.road_address);
    await sheet.getByRole('button', { name: '전화번호 복사' }).click();
    await expect(app.toast('전화번호를 복사했어요')).toBeVisible();
    expect(await page.evaluate(() => window.__ping.clipboard)).toBe(PLACES.daiso.phone);
    await expect(sheet.getByRole('link', { name: /네이버 지도에서 보기/ })).toBeVisible();
    await expect(page.getByTestId('ad-place')).toBeVisible();
  });

  test('시트에서 품목을 모두 체크하면 "다 샀어요" 토스트가 뜨고 그 브랜드 핀이 사라진다', async ({ app, page }) => {
    await app.open({ brands: [DAISO, OLIVE] });
    await app.pin(PLACES.daiso.name).click();
    const sheet = page.getByTestId('bottom-sheet');
    await sheet.getByRole('checkbox', { name: '건전지' }).click();
    await expect(sheet.getByRole('checkbox', { name: '건전지' })).toBeChecked();
    await expect(app.button('살 것 2개')).toBeVisible();
    await sheet.getByRole('checkbox', { name: '수세미' }).click();
    await expect(app.toast('다 샀어요! 다이소 알림을 멈출게요')).toBeVisible();
    await expect(app.pin(PLACES.daiso.name)).toHaveCount(0);
    await expect(sheet).toHaveCount(0);
    await expect(app.pin(PLACES.olive.name)).toBeVisible();
    await expect(app.button('살 것 1개')).toBeVisible();
  });

  test('시트에서 "이 지점은 그만 알리기"를 누르면 그 지점을 감시에서 빼고 설정에 남긴다', async ({ app, page }) => {
    await app.open({ brands: [DAISO] });
    await expect.poll(() => app.regions()).toContain(`place:${PLACES.daiso.id}`);
    await app.pin(PLACES.daiso.name).click();
    await app.button(/자세히$/).click();
    await app.button('이 지점은 그만 알리기').click();
    await expect(app.toast('이 지점은 그만 알릴게요')).toBeVisible();
    await expect(app.text('그만 알리는 지점이에요 · 설정에서 되돌릴 수 있어요')).toBeVisible();
    await expect.poll(() => app.regions()).not.toContain(`place:${PLACES.daiso.id}`);
    await app.tapMapEmpty();
    await app.goTab('설정');
    await expect(app.button(`${PLACES.daiso.name} 다시 알리기`)).toBeVisible();
  });

  test('+ 버튼으로 등록 화면을 연다', async ({ app }) => {
    await app.open({ brands: [DAISO] });
    await app.button('사야 할 것 추가').click();
    await expect(app.heading('사야 할 것 추가')).toBeVisible();
  });

  test('항상 허용이면 가까운 지점과 재조회 영역을 지오펜스로 등록한다', async ({ app }) => {
    await app.open({ brands: [DAISO, OLIVE, { name: '이마트', items: ['우유'] }] });
    await expect
      .poll(() => app.regions())
      .toEqual([`place:${PLACES.daiso.id}`, `place:${PLACES.olive.id}`, `place:${PLACES.emart.id}`, 'refresh']);
  });

  test("위치를 '앱 사용 중'만 허용하면 안내 띠를 보여 주고 지오펜스 없이 지도에만 지점을 보여 준다", async ({
    app,
    page,
  }) => {
    await app.open({ location: 'whileInUse', brands: [DAISO] });
    await expect(app.text("앱을 닫아도 알림을 받으려면 위치를 '항상 허용'으로 바꿔 주세요")).toBeVisible();
    await expect(app.button('설정 열기')).toBeVisible();
    await expect(app.pin(PLACES.daiso.name)).toBeVisible();
    expect(await page.evaluate(() => window.__ping.geofence.started)).toBe(false);
  });

  test('위치를 거부했으면 위치를 허용해 달라는 띠를 보여 주고 지점을 부르지 않는다', async ({ app, server }) => {
    await app.open({ location: 'denied', brands: [DAISO] });
    await expect(app.text('위치를 허용해야 알림이 와요')).toBeVisible();
    await expect(app.pin(PLACES.daiso.name)).toHaveCount(0);
    expect(server.callsOf('nearby-places')).toHaveLength(0);
  });

  test('인터넷이 끊기면 연결을 확인하라는 띠가 뜨고, 다시 연결되면 사라진다', async ({ app, context }) => {
    await app.open();
    await expect(app.button('사야 할 것 적기')).toBeVisible();
    await context.setOffline(true);
    await expect(app.text('인터넷 연결을 확인해 주세요')).toBeVisible();
    await context.setOffline(false);
    await expect(app.text('인터넷 연결을 확인해 주세요')).toHaveCount(0);
  });

  test('매장 정보를 불러오지 못하면 띠가 뜨고, 다시 시도로 불러온다', async ({ app, server }) => {
    server.nearbyDown = true;
    await app.open({ brands: [DAISO] });
    await expect(app.text('매장 정보를 불러오지 못했어요')).toBeVisible();
    await expect(app.pin(PLACES.daiso.name)).toHaveCount(0);
    server.nearbyDown = false;
    await app.button('다시 시도').click();
    await expect(app.pin(PLACES.daiso.name)).toBeVisible();
    await expect(app.text('매장 정보를 불러오지 못했어요')).toHaveCount(0);
  });

  test('오프라인이 되어도 이미 받아 둔 지점은 지도에 남는다', async ({ app, server }) => {
    await app.open({ brands: [DAISO] });
    await expect(app.pin(PLACES.daiso.name)).toBeVisible();
    server.nearbyDown = true;
    await app.page.reload();
    await expect(app.text('매장 정보를 불러오지 못했어요')).toBeVisible();
    await expect(app.pin(PLACES.daiso.name)).toBeVisible();
  });

  test('위치를 받지 못하면 지점을 부르지 않는다', async ({ app, server }) => {
    await app.open({ position: null, brands: [DAISO] });
    await expect(app.button('살 것 2개')).toBeVisible();
    await app.page.waitForTimeout(500);
    expect(server.callsOf('nearby-places')).toHaveLength(0);
    await expect(app.pin(PLACES.daiso.name)).toHaveCount(0);
  });

  test('멀리 있어도 주변 지점을 받아 지도에 보여 준다', async ({ app }) => {
    await app.open({ position: FAR, brands: [DAISO] });
    await expect(app.pin(PLACES.daiso.name)).toBeVisible();
  });
});
