import { expect, test } from '../support/fixtures';

test.describe('온보딩', () => {
  test('처음 실행하면 약관 동의 화면(1/4단계)이 열린다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none' });
    await expect(page).toHaveURL(/\/onboarding\/1$/);
    await expect(page.getByLabel('4단계 중 1단계')).toBeVisible();
    await expect(app.text('시작하려면 아래 약관에 동의해 주세요.')).toBeVisible();
  });

  test('필수 약관 셋을 모두 체크하기 전에는 다음 버튼이 꺼져 있다', async ({ app }) => {
    await app.open({ onboarded: false, location: 'none' });
    const next = app.button('다음');
    await expect(next).toBeDisabled();
    await app.checkbox('(필수) 서비스 이용약관').click();
    await app.checkbox('(필수) 개인정보 처리방침').click();
    await expect(next).toBeDisabled();
    await app.checkbox('(필수) 위치정보 이용약관').click();
    await expect(next).toBeEnabled();
    // 하나를 다시 풀면 꺼진다
    await app.checkbox('(필수) 개인정보 처리방침').click();
    await expect(next).toBeDisabled();
  });

  test('전체 동의를 누르면 모두 체크되고, 다시 누르면 모두 풀린다', async ({ app }) => {
    await app.open({ onboarded: false, location: 'none' });
    const all = app.checkbox('전체 동의');
    const terms = ['(필수) 서비스 이용약관', '(필수) 개인정보 처리방침', '(필수) 위치정보 이용약관'];
    await all.click();
    await expect(all).toBeChecked();
    for (const t of terms) await expect(app.checkbox(t)).toBeChecked();
    await expect(app.button('다음')).toBeEnabled();
    await all.click();
    await expect(all).not.toBeChecked();
    for (const t of terms) await expect(app.checkbox(t)).not.toBeChecked();
    await expect(app.button('다음')).toBeDisabled();
  });

  test('개별 약관 셋을 모두 체크하면 전체 동의도 체크된다', async ({ app }) => {
    await app.open({ onboarded: false, location: 'none' });
    await app.checkbox('(필수) 서비스 이용약관').click();
    await app.checkbox('(필수) 개인정보 처리방침').click();
    await expect(app.checkbox('전체 동의')).not.toBeChecked();
    await app.checkbox('(필수) 위치정보 이용약관').click();
    await expect(app.checkbox('전체 동의')).toBeChecked();
  });

  for (const [index, title] of [
    [0, '서비스 이용약관'],
    [1, '개인정보 처리방침'],
    [2, '위치정보 이용약관'],
  ] as const) {
    test(`'보기'를 누르면 ${title} 본문이 열리고 뒤로 돌아올 수 있다`, async ({ app, page }) => {
      await app.open({ onboarded: false, location: 'none' });
      await page.getByRole('link', { name: '보기' }).nth(index).click();
      await expect(app.heading(title)).toBeVisible();
      await app.button('뒤로').click();
      await expect(page.getByLabel('4단계 중 1단계')).toBeVisible();
    });
  }

  test('위치를 항상 허용하면 알림 권한도 묻고 알림 시간대 단계(3/4)로 넘어간다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none', answers: { foreground: 'granted', background: 'granted' } });
    await app.checkbox('전체 동의').click();
    await app.button('다음').click();
    await expect(page.getByLabel('4단계 중 2단계')).toBeVisible();
    await expect(app.text('매장 근처 알림에 위치가 필요해요')).toBeVisible();
    await app.button('허용하기').click();
    await expect(page.getByLabel('4단계 중 3단계')).toBeVisible();
    await expect(app.text(/이 시간에만/)).toBeVisible();
    expect(await page.evaluate(() => window.__ping.perms)).toEqual({
      foreground: 'granted',
      background: 'granted',
      notifications: 'granted',
    });
  });

  test("위치를 '앱 사용 중'만 허용하면 항상 허용 안내가 한 번 더 나오고, 나중에 할게요로 넘어간다", async ({
    app,
    page,
  }) => {
    await app.open({ onboarded: false, location: 'none', answers: { foreground: 'granted', background: 'denied' } });
    await page.goto('/onboarding/2');
    await app.button('허용하기').click();
    await expect(app.text(/항상 허용이 필요해요/)).toBeVisible();
    await expect(app.button('설정 열기')).toBeVisible();
    await expect(page.getByLabel('4단계 중 2단계')).toBeVisible();
    await app.button('나중에 할게요').click();
    await expect(page.getByLabel('4단계 중 3단계')).toBeVisible();
  });

  test('위치를 거부해도 다음 단계로 넘어간다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none', answers: { foreground: 'denied' } });
    await page.goto('/onboarding/2');
    await app.button('허용하기').click();
    await expect(page.getByLabel('4단계 중 3단계')).toBeVisible();
  });

  test('나중에 할게요를 누르면 권한을 묻지 않고 다음 단계로 넘어간다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none' });
    await page.goto('/onboarding/2');
    await app.button('나중에 할게요').click();
    await expect(page.getByLabel('4단계 중 3단계')).toBeVisible();
    // 가짜 OS 권한은 묻지 않은 그대로다
    const perms = await page.evaluate(() => window.__ping.perms);
    expect(perms.foreground).toBe('undetermined');
    expect(perms.notifications).toBe('undetermined');
  });

  test('알림 시간대를 고르지 않으면 기본값(오전 8시~오후 10시)으로 저장된다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none' });
    await page.goto('/onboarding/3');
    await expect(app.text('오전 8시')).toBeVisible();
    await expect(app.text('오후 10시')).toBeVisible();
    await app.button('다음').click();
    await expect(page.getByLabel('4단계 중 4단계')).toBeVisible();
    const s = await app.repo((r) => r.getSettings());
    expect(s.windowStartMin).toBe(8 * 60);
    expect(s.windowEndMin).toBe(22 * 60);
  });

  test('알림 시간대 손잡이를 끌어 바꾸면 그 값이 저장된다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none' });
    await page.goto('/onboarding/3');
    const end = page.getByRole('slider', { name: '끝 시각' });
    const box = (await end.boundingBox())!;
    // 끝 손잡이를 왼쪽으로 끌어 더 이른 시각으로
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x - 60, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(app.text('오후 10시')).toHaveCount(0);
    await app.button('다음').click();
    const s = await app.repo((r) => r.getSettings());
    expect(s.windowEndMin).toBeLessThan(22 * 60);
    expect(s.windowEndMin % 60).toBe(0);
  });

  test('준비 완료에서 시작하기를 누르면 지도 탭이 열리고, 다시 열어도 온보딩이 나오지 않는다', async ({
    app,
    page,
  }) => {
    await app.open({ onboarded: false, location: 'none' });
    await page.goto('/onboarding/4');
    await expect(app.text('준비 완료!')).toBeVisible();
    await app.button('시작하기').click();
    await expect(app.text('사야 할 것을 적어 두면, 근처를 지날 때 알려 드릴게요')).toBeVisible();
    await expect(page).not.toHaveURL(/onboarding/);
    await page.reload();
    await expect(app.button('사야 할 것 적기')).toBeVisible();
    await expect(page).not.toHaveURL(/onboarding/);
  });

  test('처음부터 끝까지 온보딩을 마칠 수 있다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none' });
    await app.checkbox('전체 동의').click();
    await app.button('다음').click();
    await app.button('허용하기').click();
    await app.button('다음').click();
    await app.button('시작하기').click();
    await expect(app.tab('지도')).toBeVisible();
    expect((await app.repo((r) => r.getSettings())).onboarded).toBe(true);
  });

  test('범위를 벗어난 단계 주소는 가장 가까운 단계로 맞춘다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none' });
    await page.goto('/onboarding/9');
    await expect(page.getByLabel('4단계 중 4단계')).toBeVisible();
    await page.goto('/onboarding/abc');
    await expect(page.getByLabel('4단계 중 1단계')).toBeVisible();
  });
});
