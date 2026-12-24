import { expect, PLACES, test } from '../support/fixtures';

const DAISO = { name: '다이소', items: ['건전지'] };

test.describe('설정 탭', () => {
  test.describe('오늘은 알림 끄기', () => {
    test('"오늘은 끄기"를 고르면 내일 0시까지 끄고, "알림 받기"로 되돌린다', async ({ app, page }) => {
      await app.open({ path: '/settings' });
      const off = page.getByRole('radio', { name: '오늘은 끄기' });
      const on = page.getByRole('radio', { name: '알림 받기' });
      await expect(on).toHaveAttribute('aria-selected', 'true');
      await off.click();
      await expect(off).toHaveAttribute('aria-selected', 'true');
      await expect(app.text('내일 0시에 다시 켜져요')).toBeVisible();
      expect((await app.repo((r) => r.getSettings())).pausedUntil).toBe(
        new Date('2026-12-20T00:00:00+09:00').getTime(),
      );
      await on.click();
      await expect(app.text('내일 0시에 다시 켜져요')).toHaveCount(0);
      expect((await app.repo((r) => r.getSettings())).pausedUntil).toBe(0);
    });

    test('끈 시각이 이미 지났으면 꺼지지 않은 것으로 보인다', async ({ app, page }) => {
      await app.open({ path: '/settings', settings: { pausedUntil: new Date('2026-12-19T00:00:00+09:00').getTime() } });
      await expect(page.getByRole('radio', { name: '알림 받기' })).toHaveAttribute('aria-selected', 'true');
    });
  });

  test.describe('알림 반경', () => {
    test('기본 반경은 100m이고 반경 미리보기 지도를 보여 준다', async ({ app, page }) => {
      await app.open({ path: '/settings' });
      await expect(page.getByRole('slider', { name: '알림 반경' })).toHaveAttribute('aria-valuetext', '100미터');
      await expect(app.text('100m')).toBeVisible();
      await expect(app.text('매장이 거의 보이는 거리예요.')).toBeVisible();
      await expect(page.getByLabel('반경 원 100m')).toBeAttached();
    });

    for (const [ratio, meters, hint] of [
      [1, 300, '걸어서 4분쯤 되는 거리예요. 조금 일찍 알려 드려요.'],
      [0.5, 200, '걸어서 3분쯤 되는 거리예요. 조금 일찍 알려 드려요.'],
      [0.25, 150, '걸어서 2분쯤 되는 거리예요. 조금 일찍 알려 드려요.'],
    ] as const) {
      test(`막대의 ${ratio * 100}% 지점을 누르면 ${meters}m로 저장되고 안내가 바뀐다`, async ({ app, page }) => {
        await app.open({ path: '/settings' });
        const slider = page.getByRole('slider', { name: '알림 반경' });
        // 막대 위치는 그린 뒤에 따로 재므로, 재기 전에 누르면 다른 칸이 잡힌다. 맞을 때까지 같은 곳을 다시 누른다.
        await expect(async () => {
          const box = (await slider.boundingBox())!;
          await page.mouse.click(box.x + box.width * ratio - (ratio === 1 ? 1 : 0), box.y + box.height / 2);
          await expect(slider).toHaveAttribute('aria-valuetext', `${meters}미터`, { timeout: 1_000 });
        }).toPass({ timeout: 7_000 });
        await expect(app.text(hint)).toBeVisible();
        expect((await app.repo((r) => r.getSettings())).radiusM).toBe(meters);
      });
    }

    test('손잡이를 끌어 반경을 바꾸면 손을 뗄 때 저장하고, 지오펜스도 새 반경으로 다시 등록한다', async ({
      app,
      page,
    }) => {
      await app.open({ path: '/settings', brands: [DAISO] });
      const slider = page.getByRole('slider', { name: '알림 반경' });
      const box = (await slider.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + 2, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.5, y, { steps: 6 });
      await page.mouse.move(box.x + box.width - 1, y, { steps: 6 });
      await page.mouse.up();
      await expect(slider).toHaveAttribute('aria-valuetext', '300미터');
      expect((await app.repo((r) => r.getSettings())).radiusM).toBe(300);
      await expect
        .poll(() => page.evaluate(() => window.__ping.geofence.regions.find((r) => r.identifier !== 'refresh')?.radius))
        .toBe(300);
    });

    test('바꾼 반경은 앱을 다시 열어도 남는다', async ({ app, page }) => {
      await app.open({ path: '/settings', settings: { radiusM: 250 } });
      await expect(page.getByRole('slider', { name: '알림 반경' })).toHaveAttribute('aria-valuetext', '250미터');
      await page.reload();
      await expect(page.getByRole('slider', { name: '알림 반경' })).toHaveAttribute('aria-valuetext', '250미터');
    });

    test('특정 장소 등록 화면은 설정한 반경을 따른다', async ({ app, page }) => {
      await app.open({ settings: { radiusM: 200 } });
      await app.openRegister();
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await page.getByLabel('장소 검색').fill('철물점');
      await page.getByRole('button', { name: /^가상철물점 본점/ }).click();
      await expect(app.text('반경 200m')).toBeVisible();
    });
  });

  test.describe('같은 매장 다시 알림', () => {
    test('기본은 "하루 뒤"이고 "1시간 뒤"로 바꾸면 저장된다', async ({ app, page }) => {
      await app.open({ path: '/settings' });
      const day = page.getByRole('radio', { name: '하루 뒤' });
      const hour = page.getByRole('radio', { name: '1시간 뒤' });
      await expect(day).toHaveAttribute('aria-selected', 'true');
      await hour.click();
      await expect(hour).toHaveAttribute('aria-selected', 'true');
      expect((await app.repo((r) => r.getSettings())).cooldown).toBe('hour');
      await page.reload();
      await expect(page.getByRole('radio', { name: '1시간 뒤' })).toHaveAttribute('aria-selected', 'true');
      await expect(app.text('같은 브랜드의 다른 매장은 30분 뒤부터 다시 알려 드려요.')).toBeVisible();
    });
  });

  test.describe('알림 시간대', () => {
    test('지금 시간대를 보여 주고, 바꾸기를 누르면 고르는 막대가 열리고 닫힌다', async ({ app, page }) => {
      await app.open({ path: '/settings' });
      await expect(app.text(/08:00 –\s*22:00/)).toBeVisible();
      const toggle = app.button(/08:00.*바꾸기/);
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.click();
      await expect(page.getByRole('slider', { name: '시작 시각' })).toBeVisible();
      await expect(app.button(/닫기$/)).toHaveAttribute('aria-expanded', 'true');
      await app.button(/닫기$/).click();
      await expect(page.getByRole('slider', { name: '시작 시각' })).toHaveCount(0);
    });

    test('끝 시각이 24시면 "24:00"으로 보여 준다', async ({ app }) => {
      await app.open({ path: '/settings', settings: { windowStartMin: 0, windowEndMin: 1440 } });
      await expect(app.text(/00:00 –\s*24:00/)).toBeVisible();
    });

    test('시작 손잡이를 끌면 바로 저장된다', async ({ app, page }) => {
      await app.open({ path: '/settings' });
      await app.button(/바꾸기$/).click();
      const start = page.getByRole('slider', { name: '시작 시각' });
      await start.scrollIntoViewIfNeeded();
      const box = (await start.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 60, y, { steps: 8 });
      await page.mouse.up();
      await expect.poll(async () => (await app.repo((r) => r.getSettings())).windowStartMin).toBeGreaterThan(8 * 60);
      await expect(app.text(/08:00 –/)).toHaveCount(0);
    });
  });

  test.describe('그만 알린 지점', () => {
    test('없으면 없다고 보여 준다', async ({ app }) => {
      await app.open({ path: '/settings' });
      await expect(app.text('그만 알린 지점이 없어요')).toBeVisible();
    });

    test('그만 알린 지점을 보여 주고 "다시 알리기"로 되돌린다', async ({ app }) => {
      await app.open({ brands: [DAISO] });
      await expect.poll(() => app.regions()).toContain(`place:${PLACES.daiso.id}`);
      await app.repo((r, p) => r.mutePlace(p.id, p.name, Date.now()), { id: PLACES.daiso.id, name: PLACES.daiso.name });
      await app.goTab('설정');
      await expect(app.text(PLACES.daiso.name)).toBeVisible();
      await app.button(`${PLACES.daiso.name} 다시 알리기`).click();
      await expect(app.text('그만 알린 지점이 없어요')).toBeVisible();
      await expect.poll(() => app.regions()).toContain(`place:${PLACES.daiso.id}`);
    });
  });

  test.describe('링크', () => {
    test('약관 및 개인정보 처리방침을 연다', async ({ app }) => {
      await app.open({ path: '/settings' });
      await app.button('약관 및 개인정보 처리방침').click();
      await expect(app.heading('개인정보 처리방침')).toBeVisible();
      await app.button('뒤로').click();
      await expect(app.heading('설정')).toBeVisible();
    });

    test('브랜드 추가 요청 화면을 연다', async ({ app }) => {
      await app.open({ path: '/settings' });
      await app.button('이 브랜드도 추가해 주세요 (요청 보내기)').click();
      await expect(app.heading('이 브랜드도 추가해 주세요')).toBeVisible();
    });

    test('문의 메일 주소가 없으면 준비 중이라고 알린다', async ({ app }) => {
      await app.open({ path: '/settings' });
      await app.button('문의하기').click();
      const dialog = app.dialog('문의하기');
      await expect(dialog.getByText('문의 메일 주소를 준비하고 있어요.')).toBeVisible();
      await dialog.getByRole('button', { name: '확인' }).click();
      await expect(dialog).toHaveCount(0);
    });

    test('시험판에서는 지오펜스 확인 화면으로 등록 상태를 볼 수 있다', async ({ app, page }) => {
      await app.open({ path: '/settings', brands: [DAISO] });
      await expect.poll(() => app.regions()).toContain(`place:${PLACES.daiso.id}`);
      await page.getByText('지오펜스 확인(시험판)').click();
      await expect(page).toHaveURL(/\/debug$/);
      await page.getByText('등록 상태 보기').click();
      await expect(page.getByText(/지역 2개: place:e2e-daiso-1\(100m\), refresh\(1000m\)/)).toBeVisible();
      await expect(page.getByText(/백그라운드 위치: granted/)).toBeVisible();
    });
  });

  test.describe('내 데이터 모두 지우기', () => {
    test('확인 창에서 취소하면 아무것도 지우지 않는다', async ({ app }) => {
      await app.open({ path: '/settings', brands: [DAISO] });
      await expect(app.text('휴대폰에 저장된 브랜드·품목·사진·알림 내역을 지워요.')).toBeVisible();
      await app.button('내 데이터 모두 지우기').click();
      const dialog = app.dialog('내 데이터를 모두 지울까요?');
      await expect(dialog.getByText(/되돌릴 수 없어요/)).toBeVisible();
      await expect(dialog.getByText(/설정은 그대로 남아요/)).toBeVisible();
      await dialog.getByRole('button', { name: '취소' }).click();
      expect(await app.brands()).toHaveLength(1);
    });

    test('모두 지우면 브랜드·알림 내역·그만 알린 지점·지오펜스가 사라지고, 설정과 온보딩 완료는 남는다', async ({
      app,
      page,
    }) => {
      await app.open({ brands: [DAISO], settings: { radiusM: 200 } });
      await expect.poll(() => app.regions()).not.toEqual([]);
      await app.repo((r, p) => {
        r.mutePlace(p.id, p.name, Date.now());
        r.recordAlert({ placeId: p.id, placeName: p.name, brandNorms: [], brands: '', itemsSummary: '' }, Date.now());
      }, { id: PLACES.daiso.id, name: PLACES.daiso.name });
      await app.goTab('설정');
      await app.button('내 데이터 모두 지우기').click();
      await app.dialog('내 데이터를 모두 지울까요?').getByRole('button', { name: '모두 지우기' }).click();
      await expect(app.toast('내 데이터를 모두 지웠어요')).toBeVisible();
      await expect(app.text('그만 알린 지점이 없어요')).toBeVisible();
      expect(await app.brands()).toEqual([]);
      await expect.poll(() => app.regions()).toEqual([]);
      await app.goTab('알림');
      await expect(app.text('아직 받은 알림이 없어요')).toBeVisible();
      const s = await app.repo((r) => r.getSettings());
      expect(s.onboarded).toBe(true);
      expect(s.radiusM).toBe(200);
      await page.reload();
      await expect(page).not.toHaveURL(/onboarding/);
    });
  });
});
