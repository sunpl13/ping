import { expect, test, type PingApp } from '../support/fixtures';

async function openRequest(app: PingApp) {
  await app.open({ path: '/settings' });
  await app.button('이 브랜드도 추가해 주세요 (요청 보내기)').click();
  await expect(app.heading('이 브랜드도 추가해 주세요')).toBeVisible();
}

test.describe('브랜드 추가 요청', () => {
  test('이름을 적기 전에는 보낼 수 없다(공백만 적어도 마찬가지)', async ({ app, page }) => {
    await openRequest(app);
    await expect(app.text('지도에 나오지 않는 브랜드나 가게 이름을 적어 주세요.')).toBeVisible();
    await expect(app.button('요청 보내기')).toBeDisabled();
    await page.getByLabel('브랜드 이름').fill('   ');
    await expect(app.button('요청 보내기')).toBeDisabled();
  });

  test('보내면 서버에 이름을 전하고, 토스트 뒤 설정으로 돌아간다', async ({ app, page, server }) => {
    await openRequest(app);
    await page.getByLabel('브랜드 이름').fill('  가상문구  ');
    await app.button('요청 보내기').click();
    await expect(app.toast('요청을 보냈어요')).toBeVisible();
    await expect(app.heading('설정')).toBeVisible();
    expect(server.callsOf('brand-request')).toEqual([{ name: '가상문구' }]);
  });

  test('보내지 못하면 화면 안에 알리고, 이름을 고치면 안내가 사라진다', async ({ app, page, server }) => {
    server.requestDown = true;
    await openRequest(app);
    await page.getByLabel('브랜드 이름').fill('가상문구');
    await app.button('요청 보내기').click();
    await expect(app.text('요청을 보내지 못했어요. 잠시 뒤 다시 해 주세요')).toBeVisible();
    await expect(app.heading('이 브랜드도 추가해 주세요')).toBeVisible();
    await page.getByLabel('브랜드 이름').fill('가상문구 본점');
    await expect(app.text('요청을 보내지 못했어요. 잠시 뒤 다시 해 주세요')).toHaveCount(0);
  });

  test('실패한 뒤 다시 보내면 보내진다', async ({ app, page, server }) => {
    server.requestDown = true;
    await openRequest(app);
    await page.getByLabel('브랜드 이름').fill('가상문구');
    await app.button('요청 보내기').click();
    await expect(app.text('요청을 보내지 못했어요. 잠시 뒤 다시 해 주세요')).toBeVisible();
    server.requestDown = false;
    await app.button('요청 보내기').click();
    await expect(app.toast('요청을 보냈어요')).toBeVisible();
  });

  test('같은 이름(띄어쓰기·대소문자 무시)은 서버에 한 번만 보낸다', async ({ app, page, server }) => {
    await openRequest(app);
    await page.getByLabel('브랜드 이름').fill('Virtual Mart');
    await app.button('요청 보내기').click();
    await expect(app.heading('설정')).toBeVisible();
    await app.button('이 브랜드도 추가해 주세요 (요청 보내기)').click();
    await page.getByLabel('브랜드 이름').fill('virtualmart');
    await app.button('요청 보내기').click();
    await expect(app.toast('요청을 보냈어요')).toBeVisible();
    expect(server.callsOf('brand-request')).toHaveLength(1);
  });

  test('이름은 40자까지만 적힌다', async ({ app, page }) => {
    await openRequest(app);
    await page.getByLabel('브랜드 이름').fill('가'.repeat(50));
    await expect(page.getByLabel('브랜드 이름')).toHaveValue('가'.repeat(40));
  });

  test('뒤로를 누르면 보내지 않고 설정으로 돌아간다', async ({ app, page, server }) => {
    await openRequest(app);
    await page.getByLabel('브랜드 이름').fill('가상문구');
    await app.button('뒤로').click();
    await expect(app.heading('설정')).toBeVisible();
    expect(server.callsOf('brand-request')).toEqual([]);
  });
});
