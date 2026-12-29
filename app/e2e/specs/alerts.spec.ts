import { expect, FAR, NOW, PLACES, test, type PingApp } from '../support/fixtures';

const DAISO = { name: '다이소', items: ['건전지', '수세미'] };
const OLIVE = { name: '올리브영', items: ['선크림'] };
const DAISO_REGION = `place:${PLACES.daiso.id}`;

/** 지점 반경 밖(FAR)에서 앱을 열어 지점을 받아 둔다. 등록 직후 "이미 안에 있음" 진입 무시를 피한다. */
async function openFar(app: PingApp, o: Parameters<PingApp['open']>[0] = {}) {
  await app.open({ position: FAR, brands: [DAISO], ...o });
  await expect.poll(() => app.regions()).toContain(DAISO_REGION);
}

const at = (iso: string) => new Date(iso).getTime();

test('시험판 실측 기록에 감지한 진입과 알림 여부가 남고, 지울 수 있다', async ({ app, page }) => {
  await openFar(app);
  await app.enter(DAISO_REGION);
  await app.enter(DAISO_REGION); // 재알림 간격에 걸려 울리지 않아도 감지한 기록은 남아야 한다
  await app.goTab('설정');
  await page.getByText('지오펜스 확인(시험판)').click();
  await expect(page.getByText(/다이소 가상시청점 · 알림 요청함/)).toBeVisible();
  await expect(page.getByText(/다이소 가상시청점 · 감지함, 재알림 간격이라 안 울림/)).toBeVisible();
  await expect(page.getByText(/감시 요청 1곳 · 반경 100m · ok/).first()).toBeVisible();
  await page.getByText('기록 지우기').click();
  await app.dialog('실측 기록을 지울까요?').getByRole('button', { name: '지우기' }).click();
  await expect(page.getByText('실측 기록 0줄')).toBeVisible();
});

test.describe('알림 탭', () => {
  test('받은 알림이 없으면 안내를 보여 준다', async ({ app }) => {
    await app.open({ path: '/alerts' });
    await expect(app.heading('알림')).toBeVisible();
    await expect(app.text('아직 받은 알림이 없어요')).toBeVisible();
    await expect(app.text('최근 30일 동안 받은 알림만 보여요')).toHaveCount(0);
  });

  test('최근 30일 알림을 최신순으로 보여 주고, 시각은 오늘·어제·그 전으로 나눠 쓴다', async ({ app, page }) => {
    await app.open();
    await app.repo(
      (r, a) => {
        const add = (name: string, t: number) =>
          r.recordAlert(
            { placeId: `old-${t}`, placeName: name, brandNorms: [], brands: '', itemsSummary: `${name} 품목` },
            t,
          );
        add('오늘 지점', a.today);
        add('어제 지점', a.yesterday);
        add('지난주 지점', a.lastWeek);
        add('한 달 전 지점', a.monthAgo);
      },
      {
        today: at('2026-12-19T11:30:00+09:00'),
        yesterday: at('2026-12-18T20:05:00+09:00'),
        lastWeek: at('2026-12-10T09:00:00+09:00'),
        monthAgo: NOW.getTime() - 31 * 24 * 60 * 60 * 1000,
      },
    );
    await app.goTab('알림');
    const rows = app.active(page.getByRole('button', { name: /지점/ }));
    await expect(rows).toHaveText([/^오늘 지점.*11:30$/, /^어제 지점.*어제 20:05$/, /^지난주 지점.*12\.10$/]);
    await expect(app.text('한 달 전 지점')).toHaveCount(0);
    await expect(app.text('최근 30일 동안 받은 알림만 보여요')).toBeVisible();
  });

  test('알림을 누르면 그 지점의 도착 화면이 열린다', async ({ app, page }) => {
    await openFar(app);
    await app.enter(DAISO_REGION);
    await app.goTab('알림');
    await app.button(/다이소 가상시청점이 100m 안에 있어요/).click();
    await expect(page).toHaveURL(new RegExp(`/arrival/${PLACES.daiso.id}$`));
    await expect(app.text(PLACES.daiso.name)).toBeVisible();
  });
});

test.describe('매장 근처 알림(지오펜스 진입)', () => {
  test('진입하면 OS 알림을 띄우고, 앱을 보고 있으면 토스트로 알리며 알림 내역에 남긴다', async ({ app, page }) => {
    await openFar(app);
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([
      expect.objectContaining({
        title: '🔔 다이소 가상시청점이 100m 안에 있어요',
        body: '사려던 건전지 외 1개, 지금 들러볼까요?',
      }),
    ]);
    await expect(app.toast('다이소 가상시청점이 근처에 있어요')).toBeVisible();
    await app.button('보기').click();
    await expect(page).toHaveURL(new RegExp(`/arrival/${PLACES.daiso.id}$`));
    await app.button('뒤로').click();
    await app.goTab('알림');
    await expect(app.text('다이소 가상시청점이 100m 안에 있어요')).toBeVisible();
    await expect(app.text('사려던 건전지 외 1개')).toBeVisible();
  });

  test('반경 안의 다른 브랜드 지점도 한 알림으로 묶는다', async ({ app }) => {
    await openFar(app, { brands: [DAISO, OLIVE] });
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([
      expect.objectContaining({
        title: '🔔 근처에 다이소·올리브영이 있어요',
        body: '사려던 것 3개, 지금 들러볼까요?',
      }),
    ]);
    await expect(app.toast('다이소·올리브영이 근처에 있어요')).toBeVisible();
  });

  test('같은 지점에 바로 다시 들어오면 재알림 간격 때문에 알리지 않는다', async ({ app }) => {
    await openFar(app);
    await app.enter(DAISO_REGION);
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toHaveLength(1);
  });

  test("'오늘은 끄기'를 켜면 진입해도 알리지 않는다", async ({ app }) => {
    await openFar(app, { settings: { pausedUntil: at('2026-12-20T00:00:00+09:00') } });
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([]);
    expect(await app.repo((r, now) => r.listAlerts(now), NOW.getTime())).toEqual([]);
  });

  test('알림 시간대 밖이면 알리지 않는다', async ({ app }) => {
    await openFar(app, { settings: { windowStartMin: 13 * 60, windowEndMin: 22 * 60 } });
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([]);
  });

  test('그만 알리기 한 지점은 알리지 않는다', async ({ app }) => {
    await openFar(app);
    await app.repo((r, p) => r.mutePlace(p.id, p.name, Date.now()), { id: PLACES.daiso.id, name: PLACES.daiso.name });
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([]);
  });

  test('다 산 브랜드는 알리지 않는다', async ({ app }) => {
    await openFar(app);
    await app.repo((r) => {
      const b = r.listBrands()[0];
      r.checkAllItems(b.id, Date.now());
    });
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([]);
  });

  test('알림 권한이 없으면 띄우지 않고 내역에도 남기지 않는다', async ({ app }) => {
    await openFar(app, { notifications: 'denied' });
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([]);
    expect(await app.repo((r, now) => r.listAlerts(now), NOW.getTime())).toEqual([]);
  });

  test('이미 반경 안에서 감시를 시작하면 처음 들어오는 진입 이벤트는 무시한다', async ({ app }) => {
    await app.open({ brands: [DAISO] }); // HOME은 다이소에서 약 80m
    await expect.poll(() => app.regions()).toContain(DAISO_REGION);
    await app.enter(DAISO_REGION);
    expect(await app.notifications()).toEqual([]);
  });

  test('지점에서 나가는 이벤트는 알리지 않는다', async ({ app }) => {
    await openFar(app);
    await app.enter(DAISO_REGION, false);
    expect(await app.notifications()).toEqual([]);
  });

  test('재조회 영역을 벗어나면 지점을 다시 받아 지오펜스를 맞춘다', async ({ app, server }) => {
    await openFar(app);
    const before = server.callsOf('nearby-places').length;
    await app.enter('refresh', false);
    await expect.poll(() => server.callsOf('nearby-places').length).toBeGreaterThan(before);
  });

  test('알림 본문을 누르면 도착 화면이 열린다', async ({ app, page }) => {
    await openFar(app);
    await app.enter(DAISO_REGION);
    await page.evaluate(() => window.__ping.tapNotification());
    // from=notification: 도착 화면 열림 이벤트의 출처(src/analytics)
    await expect(page).toHaveURL(new RegExp(`/arrival/${PLACES.daiso.id}\\?from=notification$`));
    await expect(app.checkbox('건전지')).toBeVisible();
  });

  test("알림의 '샀어요'를 누르면 화면을 옮기지 않고 그 브랜드 품목을 모두 체크한다", async ({ app, page }) => {
    await openFar(app);
    await app.enter(DAISO_REGION);
    await page.evaluate(() => window.__ping.tapNotification(-1, 'bought'));
    await expect.poll(async () => (await app.brands())[0].done).toBe(true);
    await expect(page).not.toHaveURL(/arrival/);
    await expect.poll(() => app.regions()).not.toContain(DAISO_REGION);
  });
});
