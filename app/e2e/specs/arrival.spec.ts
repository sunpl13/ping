import { expect, FAR, PLACES, test, type PingApp } from '../support/fixtures';

const DAISO = { name: '다이소', items: ['건전지', '수세미'] };
const OLIVE = { name: '올리브영', items: ['선크림'] };

/** 알림 내역을 거쳐 도착 화면을 연다(앱 안에서 이동해야 뒤로 가기와 내 위치가 살아 있다) */
async function openArrival(app: PingApp, brands = [DAISO]) {
  await app.open({ position: FAR, brands });
  await expect.poll(() => app.regions()).toContain(`place:${PLACES.daiso.id}`);
  // 도착 화면의 거리 표시는 지금 위치 기준. 지점 근처로 옮긴다.
  await app.page.evaluate(() => window.__ping.setPosition(37.5666, 126.9784));
  await app.repo(
    (r, p) =>
      r.recordAlert(
        { placeId: p.id, placeName: p.name, brandNorms: [], brands: '', itemsSummary: '', title: `${p.name} 알림` },
        Date.now(),
      ),
    { id: PLACES.daiso.id, name: PLACES.daiso.name },
  );
  await app.goTab('알림');
  await app.button(new RegExp(`${PLACES.daiso.name} 알림`)).click();
  await expect(app.text(PLACES.daiso.name)).toBeVisible();
}

test.describe('도착 화면', () => {
  test('지점 이름·거리·업종·주소와 남은 품목을 보여 준다', async ({ app, page }) => {
    await openArrival(app);
    await expect(app.text('80m')).toBeVisible();
    await expect(app.text('생활용품점 · 서울 중구 가상대로 1')).toBeVisible();
    await expect(app.checkbox('건전지')).toBeVisible();
    await expect(app.checkbox('수세미')).toBeVisible();
    await expect(page.getByTestId('naver-map').filter({ visible: true }).last()).toBeVisible();
    await expect(page.getByTestId('ad-arrival')).toBeVisible();
  });

  test('품목을 하나씩 모두 체크하면 "다 샀어요" 안내 뒤 이전 화면으로 돌아간다', async ({ app }) => {
    await openArrival(app);
    await app.checkbox('건전지').click();
    await expect(app.text(/다 샀어요!/)).toHaveCount(0);
    await app.checkbox('수세미').click();
    await expect(app.text('다 샀어요! 다이소 알림을 멈출게요')).toBeVisible();
    await expect(app.heading('알림')).toBeVisible({ timeout: 5_000 });
    expect((await app.brands())[0].done).toBe(true);
  });

  test('체크를 하나 풀면 "다 샀어요" 안내가 사라지고 머문다', async ({ app }) => {
    await openArrival(app);
    await app.checkbox('건전지').click();
    await app.checkbox('수세미').click();
    await app.checkbox('수세미').click();
    await expect(app.text(/다 샀어요!/)).toHaveCount(0);
    await app.page.waitForTimeout(2_000);
    await expect(app.checkbox('건전지')).toBeVisible();
  });

  test('"모두 샀어요"를 누르면 남은 품목을 한 번에 체크하고 버튼이 꺼진다', async ({ app }) => {
    await openArrival(app);
    await app.button('모두 샀어요').click();
    await expect(app.checkbox('건전지')).toBeChecked();
    await expect(app.checkbox('수세미')).toBeChecked();
    await expect(app.button('모두 샀어요')).toBeDisabled();
    await expect(app.text('다 샀어요! 다이소 알림을 멈출게요')).toBeVisible();
  });

  test('반경 안 다른 브랜드의 품목도 브랜드 이름과 함께 보여 준다', async ({ app }) => {
    await openArrival(app, [DAISO, OLIVE]);
    await expect(app.text('다이소')).toBeVisible();
    await expect(app.text('올리브영')).toBeVisible();
    await expect(app.checkbox('선크림')).toBeVisible();
    await app.button('모두 샀어요').click();
    await expect(app.text(/^다 샀어요! (다이소·올리브영|올리브영·다이소) 알림을 멈출게요$/)).toBeVisible();
  });

  test('"이 지점은 그만 알리기"를 누르면 토스트 뒤 돌아가고 설정에 남는다', async ({ app }) => {
    await openArrival(app);
    await app.button('이 지점은 그만 알리기').click();
    await expect(app.toast('이 지점은 그만 알릴게요')).toBeVisible();
    await expect(app.heading('알림')).toBeVisible();
    await app.goTab('설정');
    await expect(app.button(`${PLACES.daiso.name} 다시 알리기`)).toBeVisible();
  });

  test('이미 다 산 브랜드만 남은 지점이면 살 것이 없다고 하고 "모두 샀어요"를 끈다', async ({ app }) => {
    await app.open({ position: FAR, brands: [DAISO] });
    await expect.poll(() => app.regions()).toContain(`place:${PLACES.daiso.id}`);
    await app.repo((r) => r.checkAllItems(r.listBrands()[0].id, Date.now()));
    await app.page.goto(`/arrival/${PLACES.daiso.id}`);
    await expect(app.text('이 지점에서 살 것이 남아 있지 않아요')).toBeVisible();
    await expect(app.button('모두 샀어요')).toBeDisabled();
  });

  test('알 수 없는 지점이면 지도에서 다시 확인하라고 안내한다', async ({ app }) => {
    await app.open({ path: '/arrival/unknown-place' });
    await expect(app.heading('도착')).toBeVisible();
    await expect(app.text('지점 정보를 찾지 못했어요. 지도에서 다시 확인해 주세요.')).toBeVisible();
    await app.button('뒤로').click();
    await expect(app.tab('지도')).toBeVisible();
  });
});
