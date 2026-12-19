import { expect, test, type PingApp } from '../support/fixtures';

async function openBrand(app: PingApp, name = '다이소') {
  await app.goTab('목록');
  await app.page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(app.heading(name)).toBeVisible();
}

test.describe('브랜드 품목 편집', () => {
  test('품목을 보여 주고, 추가 버튼과 엔터로 품목을 더한다', async ({ app, page }) => {
    await app.open({ brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await expect(app.checkbox('건전지')).toBeVisible();
    const input = page.getByLabel('새 품목');
    await expect(app.button('추가')).toBeDisabled();
    await input.fill('수세미');
    await app.button('추가').click();
    await expect(app.checkbox('수세미')).toBeVisible();
    await expect(input).toHaveValue('');
    await input.fill('고무장갑');
    await input.press('Enter');
    await expect(app.checkbox('고무장갑')).toBeVisible();
    expect((await app.brands())[0].items.map((i) => i.name)).toEqual(['건전지', '수세미', '고무장갑']);
  });

  test('공백만 적으면 품목을 더하지 않는다', async ({ app, page }) => {
    await app.open({ brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await page.getByLabel('새 품목').fill('   ');
    await expect(app.button('추가')).toBeDisabled();
    await page.getByLabel('새 품목').press('Enter');
    expect((await app.brands())[0].items).toHaveLength(1);
  });

  test('품목을 체크하고 풀 수 있다', async ({ app }) => {
    await app.open({ brands: [{ name: '다이소', items: ['건전지', '수세미'] }] });
    await openBrand(app);
    await app.checkbox('건전지').click();
    await expect(app.checkbox('건전지')).toBeChecked();
    expect((await app.brands())[0].items[0].checked).toBe(true);
    await app.checkbox('건전지').click();
    await expect(app.checkbox('건전지')).not.toBeChecked();
  });

  test('다 산 브랜드에 품목을 더하면 다시 살 것이 된다', async ({ app, page }) => {
    await app.open({ brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await app.checkbox('건전지').click();
    expect((await app.brands())[0].done).toBe(true);
    await page.getByLabel('새 품목').fill('수세미');
    await app.button('추가').click();
    await expect(app.checkbox('수세미')).toBeVisible();
    expect((await app.brands())[0].done).toBe(false);
  });

  test('품목이 여럿이면 지우기를 누르는 즉시 지운다', async ({ app }) => {
    await app.open({ brands: [{ name: '다이소', items: ['건전지', '수세미'] }] });
    await openBrand(app);
    await app.button('수세미 지우기').click();
    await expect(app.checkbox('수세미')).toHaveCount(0);
    expect((await app.brands())[0].items.map((i) => i.name)).toEqual(['건전지']);
  });

  test('마지막 품목을 지우려 하면 확인을 받고, 취소하면 그대로 둔다', async ({ app }) => {
    await app.open({ brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await app.button('건전지 지우기').click();
    const dialog = app.dialog("'다이소'를 지울까요?");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('마지막 품목을 지우면 브랜드도 목록에서 빠져요.')).toBeVisible();
    await dialog.getByRole('button', { name: '취소' }).click();
    await expect(app.checkbox('건전지')).toBeVisible();
    expect(await app.brands()).toHaveLength(1);
  });

  test('마지막 품목을 지우면 브랜드도 빠지고 목록으로 돌아간다', async ({ app }) => {
    await app.open({ brands: [{ name: '올리브영', items: ['선크림'] }] });
    await openBrand(app, '올리브영');
    await app.button('선크림 지우기').click();
    // 받침이 있는 이름은 "을"
    await app.dialog("'올리브영'을 지울까요?").getByRole('button', { name: '지우기' }).click();
    await expect(app.text('아직 등록한 브랜드가 없어요')).toBeVisible();
    expect(await app.brands()).toEqual([]);
  });

  test('품목에 사진을 붙이면 "사진 바꾸기"로 바뀐다', async ({ app }) => {
    await app.open({ photo: 'ok', brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await app.button('건전지 사진 붙이기').click();
    await expect(app.button('건전지 사진 바꾸기')).toBeVisible();
    expect((await app.brands())[0].items[0].photo).toBe(true);
  });

  test('사진 접근을 거부하면 허용해 달라는 안내가 뜬다', async ({ app }) => {
    await app.open({ photo: 'denied', brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await app.button('건전지 사진 붙이기').click();
    await expect(app.dialog('사진 접근을 허용해 주세요')).toBeVisible();
    expect((await app.brands())[0].items[0].photo).toBe(false);
  });

  test('사진 고르기를 취소하면 아무것도 바뀌지 않는다', async ({ app }) => {
    await app.open({ photo: 'cancel', brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await app.button('건전지 사진 붙이기').click();
    await expect(app.button('건전지 사진 붙이기')).toBeVisible();
    expect((await app.brands())[0].items[0].photo).toBe(false);
  });

  test('뒤로를 누르면 목록으로 돌아간다', async ({ app }) => {
    await app.open({ brands: [{ name: '다이소', items: ['건전지'] }] });
    await openBrand(app);
    await app.button('뒤로').click();
    await expect(app.heading('살 것')).toBeVisible();
  });

  test('없는 브랜드 주소로 들어오면 빈 화면과 뒤로 버튼만 보인다', async ({ app }) => {
    await app.open({ path: '/brand/999' });
    await expect(app.button('뒤로')).toBeVisible();
    await expect(app.page.getByLabel('새 품목')).toHaveCount(0);
  });
});
