import { expect, FAR, test } from '../support/fixtures';

const DAISO = { name: '다이소', items: ['건전지', '수세미'] };
const OLIVE = { name: '올리브영', items: ['선크림'] };
const NO_STORE = { name: '가상문구', items: ['볼펜'] };

test.describe('목록 탭', () => {
  test('등록한 것이 없으면 안내와 "사야 할 것 적기" 버튼을 보여 준다', async ({ app }) => {
    await app.open({ path: '/list' });
    await expect(app.heading('살 것')).toBeVisible();
    await expect(app.text('아직 등록한 브랜드가 없어요')).toBeVisible();
    await app.button('사야 할 것 적기').click();
    await expect(app.heading('사야 할 것 추가')).toBeVisible();
  });

  test('브랜드별 품목과 가까운 지점 거리를 보여 주고, 가까운 브랜드가 먼저 온다', async ({ app, page }) => {
    await app.open({ brands: [NO_STORE, OLIVE, DAISO] });
    await app.goTab('목록');
    const brandRows = page.getByRole('button', { name: /^(다이소|올리브영|가상문구)/ });
    await expect(brandRows).toHaveText([/^다이소.*가상시청점\s*80m/, /^올리브영.*가상시청점\s*\d+m/, /^가상문구/]);
    await expect(app.text('근처 매장 없음')).toBeVisible();
    await expect(app.text('4개 중 0개 샀어요')).toBeVisible();
  });

  test('품목을 체크하면 줄이 그어지고 합계가 바뀐다', async ({ app }) => {
    await app.open({ brands: [DAISO] });
    await app.goTab('목록');
    await app.checkbox('건전지').click();
    await expect(app.checkbox('건전지')).toBeChecked();
    await expect(app.text('2개 중 1개 샀어요')).toBeVisible();
    await app.checkbox('건전지').click();
    await expect(app.checkbox('건전지')).not.toBeChecked();
    await expect(app.text('2개 중 0개 샀어요')).toBeVisible();
  });

  test('브랜드 품목을 모두 체크하면 "다 샀어요" 배지가 붙고 감시에서 빠지며, 하나를 풀면 다시 감시한다', async ({
    app,
  }) => {
    await app.open({ brands: [DAISO] });
    await expect.poll(() => app.regions()).toContain('place:e2e-daiso-1');
    await app.goTab('목록');
    await app.checkbox('건전지').click();
    await app.checkbox('수세미').click();
    await expect(app.text('다 샀어요')).toBeVisible();
    await expect.poll(() => app.regions()).toEqual([]);
    await app.checkbox('수세미').click();
    await expect(app.text('다 샀어요')).toHaveCount(0);
    await expect.poll(() => app.regions()).toContain('place:e2e-daiso-1');
  });

  test('근처에 매장이 없는 브랜드는 추가 요청을 보낼 수 있다', async ({ app, server }) => {
    await app.open({ brands: [NO_STORE] });
    await app.goTab('목록');
    await app.button(/근처에서 '가상문구' 매장을 찾지 못했어요/).click();
    await expect(app.toast('요청을 보냈어요')).toBeVisible();
    expect(server.callsOf('brand-request')).toEqual([{ name: '가상문구' }]);
  });

  test('추가 요청이 실패하면 잠시 뒤 다시 해 달라고 알린다', async ({ app, server }) => {
    server.requestDown = true;
    await app.open({ brands: [NO_STORE] });
    await app.goTab('목록');
    await app.button(/근처에서 '가상문구' 매장을 찾지 못했어요/).click();
    await expect(app.toast('요청을 보내지 못했어요. 잠시 뒤 다시 해 주세요')).toBeVisible();
  });

  test('위치를 모르면 거리도 "근처 매장 없음"도 보이지 않는다', async ({ app }) => {
    await app.open({ position: null, brands: [DAISO] });
    await app.goTab('목록');
    await expect(app.checkbox('건전지')).toBeVisible();
    await expect(app.text('근처 매장 없음')).toHaveCount(0);
    await expect(app.text(/\d+m$/)).toHaveCount(0);
  });

  test('멀리 있으면 km 단위로 보여 준다', async ({ app, page }) => {
    await app.open({ position: FAR, brands: [DAISO] });
    await app.goTab('목록');
    await expect(page.getByRole('button', { name: /^다이소/ })).toHaveText(/2\.\dkm/);
  });

  test('브랜드 이름을 누르면 품목 편집 화면이 열린다', async ({ app, page }) => {
    await app.open({ brands: [DAISO] });
    await app.goTab('목록');
    await page.getByRole('button', { name: /^다이소/ }).click();
    await expect(page).toHaveURL(/\/brand\/\d+$/);
    await expect(app.heading('다이소')).toBeVisible();
  });

  test('+ 버튼으로 등록 화면을 연다', async ({ app }) => {
    await app.open({ brands: [DAISO] });
    await app.goTab('목록');
    await app.button('사야 할 것 추가').click();
    await expect(app.heading('사야 할 것 추가')).toBeVisible();
  });

  test.describe('편집', () => {
    test('편집을 누르면 제목이 "편집"이 되고 + 버튼이 숨고, 완료로 돌아온다', async ({ app }) => {
      await app.open({ brands: [DAISO, OLIVE] });
      await app.goTab('목록');
      await app.button('편집').click();
      await expect(app.heading('편집')).toBeVisible();
      await expect(app.button('사야 할 것 추가')).toHaveCount(0);
      await expect(app.button('삭제 0')).toBeDisabled();
      await app.button('완료').click();
      await expect(app.heading('살 것')).toBeVisible();
      await expect(app.button('사야 할 것 추가')).toBeVisible();
    });

    test('브랜드를 골라 지우면 목록과 저장소에서 빠진다', async ({ app }) => {
      await app.open({ brands: [DAISO, OLIVE] });
      await app.goTab('목록');
      await app.button('편집').click();
      await app.checkbox('올리브영').click();
      await expect(app.checkbox('올리브영')).toBeChecked();
      await app.button('삭제 1').click();
      await expect(app.checkbox('올리브영')).toHaveCount(0);
      expect((await app.brands()).map((b) => b.name)).toEqual(['다이소']);
      // 남은 브랜드가 있으면 편집 모드를 유지한다
      await expect(app.heading('편집')).toBeVisible();
    });

    test('전체 선택·선택 해제가 되고, 전부 지우면 빈 목록이 된다', async ({ app }) => {
      await app.open({ brands: [DAISO, OLIVE] });
      await app.goTab('목록');
      await app.button('편집').click();
      await app.button('전체 선택').click();
      await expect(app.button('삭제 2')).toBeEnabled();
      await app.button('선택 해제').click();
      await expect(app.button('삭제 0')).toBeDisabled();
      await app.button('전체 선택').click();
      await app.button('삭제 2').click();
      await expect(app.text('아직 등록한 브랜드가 없어요')).toBeVisible();
      expect(await app.brands()).toEqual([]);
      await expect.poll(() => app.regions()).toEqual([]);
    });

    test('편집을 다시 켜면 이전 선택은 풀려 있다', async ({ app }) => {
      await app.open({ brands: [DAISO, OLIVE] });
      await app.goTab('목록');
      await app.button('편집').click();
      await app.checkbox('다이소').click();
      await app.button('완료').click();
      await app.button('편집').click();
      await expect(app.button('삭제 0')).toBeDisabled();
    });
  });
});
