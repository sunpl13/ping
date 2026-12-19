import { expect, test } from '../support/fixtures';

test.describe('화면 이동', () => {
  test('하단 탭 네 개로 지도·목록·알림·설정을 오간다', async ({ app, page }) => {
    await app.open();
    for (const name of ['지도', '목록', '알림', '설정'] as const) await expect(app.tab(name)).toBeVisible();
    await app.goTab('목록');
    await expect(page).toHaveURL(/\/list$/);
    await expect(app.heading('살 것')).toBeVisible();
    await app.goTab('알림');
    await expect(page).toHaveURL(/\/alerts$/);
    await expect(app.heading('알림')).toBeVisible();
    await app.goTab('설정');
    await expect(page).toHaveURL(/\/settings$/);
    await expect(app.heading('설정')).toBeVisible();
    await app.goTab('지도');
    await expect(app.button('현위치로 이동')).toBeVisible();
    await expect(app.tab('지도')).toHaveAttribute('aria-selected', 'true');
  });

  test('온보딩을 마치지 않았으면 어느 탭 주소로 들어와도 온보딩으로 보낸다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none', path: '/settings' });
    await expect(page).toHaveURL(/\/onboarding\/1$/);
  });

  test('약관 종류를 알 수 없으면 서비스 이용약관을 보여 준다', async ({ app }) => {
    await app.open({ path: '/terms/unknown' });
    await expect(app.heading('서비스 이용약관')).toBeVisible();
  });

  for (const [kind, title] of [
    ['service', '서비스 이용약관'],
    ['privacy', '개인정보 처리방침'],
    ['location', '위치정보 이용약관'],
  ] as const) {
    test(`약관 주소(/terms/${kind})로 ${title}을 연다`, async ({ app }) => {
      await app.open({ path: `/terms/${kind}` });
      await expect(app.heading(title)).toBeVisible();
    });
  }

  test('바로 들어온 화면에서 뒤로를 누르면 지도 탭으로 간다', async ({ app, page }) => {
    await app.open({ path: '/terms/privacy' });
    await app.button('뒤로').click();
    await expect(app.tab('지도')).toBeVisible();
    await expect(page).not.toHaveURL(/terms/);
  });

  test('토스트의 "보러가기"를 누르면 지도 탭으로 간다', async ({ app, page }) => {
    await app.open({ position: null });
    await app.register('다이소', ['건전지']);
    await app.goTab('목록');
    await app.button('보러가기 ›').click();
    await expect(app.button('현위치로 이동')).toBeVisible();
    await expect(page).toHaveURL(/localhost:\d+\/(\?.*)?$/);
  });
});
