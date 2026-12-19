import { expect, FAR, PLACES, test } from '../support/fixtures';

test.describe('사야 할 것 등록', () => {
  test('빈 지도의 "사야 할 것 적기"로 등록 화면이 열린다', async ({ app }) => {
    await app.open();
    await expect(app.text('사야 할 것을 적어 두면, 근처를 지날 때 알려 드릴게요')).toBeVisible();
    await app.openRegister();
    await expect(app.text('어디서 살까요?')).toBeVisible();
    await expect(app.text('무엇을 살까요?')).toBeVisible();
    await expect(app.page.getByTestId('ad-register')).toBeVisible();
  });

  test('브랜드와 품목을 모두 적어야 저장 버튼이 켜진다', async ({ app, page }) => {
    await app.open();
    await app.openRegister();
    const save = app.button('저장');
    await expect(save).toBeDisabled();
    await app.brandInput().fill('다이소');
    await expect(save).toBeDisabled();
    await page.getByLabel('품목 1', { exact: true }).fill('   ');
    await expect(save).toBeDisabled(); // 공백만 있으면 품목이 없는 것
    await page.getByLabel('품목 1', { exact: true }).fill('건전지 AA');
    await expect(save).toBeEnabled();
    await app.brandInput().fill('  ');
    await expect(save).toBeDisabled();
  });

  test('브랜드 칸이 비면 "어디서든", 적으면 그 이름으로 안내한다', async ({ app }) => {
    await app.open();
    await app.openRegister();
    await expect(app.text(/같은 이름의 매장\s*어디서든\s*알려 드려요/)).toBeVisible();
    await app.brandInput().fill('철물점');
    await expect(app.text(/근처를 지나가면\s*철물점\s*어디서든 알려 드려요/)).toBeVisible();
  });

  test('추천 칩을 누르면 브랜드 칸이 채워지고 칩이 선택된다', async ({ app }) => {
    await app.open();
    await app.openRegister();
    for (const name of ['다이소', '올리브영', '이마트', '약국']) await expect(app.button(name)).toBeVisible();
    await app.button('올리브영').click();
    await expect(app.brandInput()).toHaveValue('올리브영');
    await expect(app.button('올리브영')).toHaveAttribute('aria-selected', 'true');
    await expect(app.button('다이소')).toHaveAttribute('aria-selected', 'false');
  });

  test('브랜드를 적는 중에 맞는 이름을 추천하고, 고르면 채워진다', async ({ app }) => {
    await app.open();
    await app.openRegister();
    await app.brandInput().fill('올리');
    // 휴대폰은 추천을 눌러도 키보드(포커스)가 남지만(keyboardShouldPersistTaps), 웹은 누르는 순간 포커스가 빠져
    // 추천 목록이 닫힌다. 포커스를 옮기지 않는 합성 클릭으로 누른다.
    await app.button('올리브영 고르기').dispatchEvent('click');
    await expect(app.brandInput()).toHaveValue('올리브영');
  });

  test('품목 줄을 더하고 지울 수 있고, 마지막 줄을 지우면 빈 줄이 남는다', async ({ app, page }) => {
    await app.open();
    await app.openRegister();
    await page.getByLabel('품목 1', { exact: true }).fill('건전지');
    await app.button('품목 추가').click();
    await page.getByLabel('품목 2', { exact: true }).fill('수세미');
    await app.button('품목 추가').click();
    await expect(page.getByLabel('품목 3', { exact: true })).toBeVisible();
    await app.button('수세미 지우기').click();
    await expect(page.getByLabel('품목 2', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('품목 3', { exact: true })).toHaveCount(0);
    await app.button('빈 품목 지우기').click();
    await app.button('건전지 지우기').click();
    await expect(page.getByLabel('품목 1', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('품목 2', { exact: true })).toHaveCount(0);
  });

  test('저장하면 완료 토스트가 뜨고 목록에 브랜드와 품목이 보인다(빈 줄은 빠진다)', async ({ app, page }) => {
    await app.open({ position: FAR });
    await app.openRegister();
    await app.brandInput().fill('다이소');
    await page.getByLabel('품목 1', { exact: true }).fill('건전지 AA');
    await app.button('품목 추가').click();
    await app.button('품목 추가').click();
    await page.getByLabel('품목 3', { exact: true }).fill('수세미');
    await app.button('저장').click();
    await expect(app.toast("'다이소' 등록 완료!")).toBeVisible();
    await expect(app.button('보러가기 ›')).toBeVisible();
    expect(await app.brands()).toEqual([
      {
        name: '다이소',
        done: false,
        items: [
          { name: '건전지 AA', checked: false, photo: false },
          { name: '수세미', checked: false, photo: false },
        ],
      },
    ]);
    await app.goTab('목록');
    await expect(app.button(/^다이소/)).toBeVisible();
    await expect(app.checkbox('건전지 AA')).toBeVisible();
    await expect(app.checkbox('수세미')).toBeVisible();
  });

  test('같은 브랜드를 다시 등록하면 한 브랜드로 품목이 합쳐진다', async ({ app }) => {
    await app.open({ position: FAR });
    await app.register('다이소', ['건전지']);
    await app.register(' 다 이 소 ', ['수세미']);
    const brands = await app.brands();
    expect(brands).toHaveLength(1);
    expect(brands[0].items.map((i) => i.name)).toEqual(['건전지', '수세미']);
  });

  test('한 번 등록한 브랜드는 "최근"에 보이고 누르면 채워진다', async ({ app }) => {
    await app.open({ position: FAR });
    await app.register('가상문구', ['볼펜']);
    await app.openRegister();
    await app.button('최근 가상문구').click();
    await expect(app.brandInput()).toHaveValue('가상문구');
  });

  test('저장하지 않고 뒤로 가면 아무것도 저장되지 않는다', async ({ app, page }) => {
    await app.open();
    await app.openRegister();
    await app.brandInput().fill('다이소');
    await page.getByLabel('품목 1', { exact: true }).fill('건전지');
    await app.button('뒤로').click();
    await expect(app.button('사야 할 것 적기')).toBeVisible();
    expect(await app.brands()).toEqual([]);
  });

  test('등록할 때 이미 매장 반경 안이면 "지금 ~ 거리에 있어요" 토스트를 띄우고, 누르면 지도에서 그 지점을 연다', async ({
    app,
    page,
  }) => {
    await app.open();
    await app.register('다이소', ['건전지']);
    await expect(app.toast('지금 다이소 가상시청점이 80m 거리에 있어요')).toBeVisible();
    await app.button('지도에서 보기 ›').click();
    await expect(page.getByTestId('bottom-sheet')).toBeVisible();
    await expect(page.getByTestId('bottom-sheet').getByText(PLACES.daiso.name)).toBeVisible();
  });

  test('반경 밖에서 등록하면 근처 토스트는 뜨지 않는다', async ({ app, page }) => {
    await app.open({ position: FAR });
    await app.register('다이소', ['건전지']);
    await expect(app.toast("'다이소' 등록 완료!")).toBeVisible();
    await page.waitForTimeout(500);
    await expect(app.toast(/거리에 있어요/)).toHaveCount(0);
  });

  test.describe('사진 붙이기', () => {
    test('사진 보관함에서 고르면 품목 줄에 사진이 붙고 저장된다', async ({ app, page }) => {
      await app.open({ position: FAR, photo: 'ok' });
      await app.openRegister();
      await app.brandInput().fill('다이소');
      await page.getByLabel('품목 1', { exact: true }).fill('건전지');
      await app.button('사진 붙이기').click();
      await app.dialog('사진 붙이기').getByRole('button', { name: '사진 보관함에서 고르기' }).click();
      await expect(app.button('사진 바꾸기')).toBeVisible();
      await app.button('저장').click();
      expect((await app.brands())[0].items[0].photo).toBe(true);
    });

    test('사진을 찍어서 붙일 수도 있다', async ({ app }) => {
      await app.open({ photo: 'ok' });
      await app.openRegister();
      await app.button('사진 붙이기').click();
      await app.dialog('사진 붙이기').getByRole('button', { name: '사진 찍기' }).click();
      await expect(app.button('사진 바꾸기')).toBeVisible();
    });

    test('취소하면 사진이 붙지 않는다', async ({ app }) => {
      await app.open({ photo: 'ok' });
      await app.openRegister();
      await app.button('사진 붙이기').click();
      await app.dialog('사진 붙이기').getByRole('button', { name: '취소' }).click();
      await expect(app.button('사진 붙이기')).toBeVisible();
      await expect(app.dialog('사진 붙이기')).toHaveCount(0);
    });

    test('사진 접근을 거부하면 허용해 달라는 안내가 뜬다', async ({ app }) => {
      await app.open({ photo: 'denied' });
      await app.openRegister();
      await app.button('사진 붙이기').click();
      await app.dialog('사진 붙이기').getByRole('button', { name: '사진 보관함에서 고르기' }).click();
      await expect(app.dialog('사진 접근을 허용해 주세요')).toBeVisible();
      await app.dialog('사진 접근을 허용해 주세요').getByRole('button', { name: '확인' }).click();
      await expect(app.button('사진 붙이기')).toBeVisible();
    });
  });

  test.describe('특정 장소', () => {
    test('가게를 검색해 한 곳을 고르면 반경과 함께 보여 주고, 저장하면 그 장소 이름으로 등록된다', async ({
      app,
      page,
      server,
    }) => {
      await app.open();
      await app.openRegister();
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await expect(app.text(/에서만 알려 드려요/)).toBeVisible();
      await page.getByLabel('장소 검색').fill('철물점');
      const row = page.getByRole('button', { name: /^가상철물점 본점, 서울 중구 가상길 10, \d+m$/ });
      await expect(row).toBeVisible();
      await expect(page.getByRole('button', { name: /^가상철물점 시청점/ })).toBeVisible();
      // 위치가 있으면 정확한 좌표 대신 셀만 보낸다
      const sent = server.callsOf('place-search').at(-1)!;
      expect(sent.query).toBe('철물점');
      expect(typeof sent.cell).toBe('string');
      await row.click();
      await expect(app.text('반경 100m')).toBeVisible();
      await expect(app.text('가상철물점 본점')).toBeVisible();
      await expect(app.button('다시 고르기')).toBeVisible();
      await page.getByLabel('품목 1', { exact: true }).fill('못');
      await app.button('저장').click();
      // 고른 곳이 반경(100m) 안이라 등록 완료 토스트 뒤에 근처 토스트가 이어 뜬다
      await expect(app.toast('지금 가상철물점 본점이 56m 거리에 있어요')).toBeVisible();
      expect((await app.brands()).map((b) => b.name)).toEqual(['가상철물점 본점']);
      // 고른 한 곳만 지오펜스로 감시한다
      await expect.poll(() => app.regions()).toContain('place:kakao:e2e-kakao-101');
    });

    test('다시 고르기를 누르면 검색으로 돌아간다', async ({ app, page }) => {
      await app.open();
      await app.openRegister();
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await page.getByLabel('장소 검색').fill('철물점');
      await page.getByRole('button', { name: /^가상철물점 본점/ }).click();
      await app.button('다시 고르기').click();
      await expect(page.getByLabel('장소 검색')).toBeVisible();
      await expect(app.button('저장')).toBeDisabled();
    });

    test('찾는 곳이 없으면 다른 이름으로 검색해 보라고 안내한다', async ({ app, page }) => {
      await app.open();
      await app.openRegister();
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await page.getByLabel('장소 검색').fill('없는가게');
      await expect(app.text('근처에서 찾지 못했어요. 다른 이름으로 검색해 보세요.')).toBeVisible();
    });

    test('검색에 실패하면 연결을 확인하라고 안내하고, 엔터로 다시 찾을 수 있다', async ({ app, page, server }) => {
      server.searchDown = true;
      await app.open();
      await app.openRegister();
      await page.getByRole('radio', { name: '특정 장소' }).click();
      const input = page.getByLabel('장소 검색');
      await input.fill('철물점');
      await expect(app.text('검색하지 못했어요. 연결을 확인하고 다시 시도해 주세요.')).toBeVisible();
      server.searchDown = false;
      await input.press('Enter');
      await expect(page.getByRole('button', { name: /^가상철물점 본점/ })).toBeVisible();
    });

    test('검색어 지우기 버튼으로 검색어를 비운다', async ({ app, page }) => {
      await app.open();
      await app.openRegister();
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await page.getByLabel('장소 검색').fill('철물점');
      await app.button('검색어 지우기').click();
      await expect(page.getByLabel('장소 검색')).toHaveValue('');
      await expect(app.button('검색어 지우기')).toHaveCount(0);
    });

    test('모드를 오가도 각 모드에 적은 값이 남아 있다', async ({ app, page }) => {
      await app.open();
      await app.openRegister();
      await app.brandInput().fill('다이소');
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await page.getByLabel('장소 검색').fill('철물점');
      await page.getByRole('radio', { name: '근처 아무 곳' }).click();
      await expect(app.brandInput()).toHaveValue('다이소');
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await expect(page.getByLabel('장소 검색')).toHaveValue('철물점');
    });

    test('특정 장소 모드에서 장소를 고르지 않으면 저장할 수 없다', async ({ app, page }) => {
      await app.open();
      await app.openRegister();
      await app.brandInput().fill('다이소');
      await page.getByLabel('품목 1', { exact: true }).fill('건전지');
      await expect(app.button('저장')).toBeEnabled();
      await page.getByRole('radio', { name: '특정 장소' }).click();
      await expect(app.button('저장')).toBeDisabled();
    });
  });
});
