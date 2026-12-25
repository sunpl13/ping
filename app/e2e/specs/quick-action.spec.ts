import { expect, test } from '../support/fixtures';

// 앱 아이콘 빠른 실행 "살 것 추가". Android는 ping://register?source=quick_action 딥링크로 들어오므로
// 웹에서는 같은 경로를 바로 열어 확인한다(iOS 네이티브 전달은 기기에서 확인: docs/home-widget/quick-action.md).
const QUICK_ADD_PATH = '/register?source=quick_action';

test.describe('빠른 실행 "살 것 추가"', () => {
  test('등록 화면이 바로 열리고, 저장하면 출처가 quick_action으로 남는다', async ({ app, page }) => {
    await app.open({ path: QUICK_ADD_PATH });
    await expect(app.heading('사야 할 것 추가')).toBeVisible();
    await app.brandInput().fill('다이소');
    await page.getByLabel('품목 1', { exact: true }).fill('건전지 AA');
    await app.button('저장').click();
    // 아래에 깔린 화면이 없어도 지도 탭으로 돌아간다
    await expect(app.heading('사야 할 것 추가')).toHaveCount(0);
    await expect(app.tab('지도')).toBeVisible();
    expect(await app.repo((r) => r.eventCounts())).toEqual([
      { name: 'register_completed', source: 'quick_action', count: 1 },
    ]);
  });

  test('앱 안에서 연 등록은 출처가 app으로 남는다', async ({ app }) => {
    await app.open();
    await app.register('다이소', ['건전지 AA']);
    expect(await app.repo((r) => r.eventCounts())).toEqual([{ name: 'register_completed', source: 'app', count: 1 }]);
  });

  test('온보딩 전이면 온보딩이 먼저 나오고, 마치면 등록 화면이 열린다', async ({ app, page }) => {
    await app.open({ onboarded: false, location: 'none', path: QUICK_ADD_PATH });
    await expect(page).toHaveURL(/\/onboarding\/1$/);
    await app.checkbox('전체 동의').click();
    await app.button('다음').click();
    await app.button('계속').click();
    await app.button('다음').click();
    await app.button('시작하기').click();
    await expect(app.heading('사야 할 것 추가')).toBeVisible();
    await expect(page).toHaveURL(/\/register\?source=quick_action$/);
  });
});
