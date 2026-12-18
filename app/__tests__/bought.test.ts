import type { NotificationResponse } from 'expo-notifications';

import { BOUGHT_ACTION, boughtActionFrom } from '@/notify/bought';

import { memoryRepo } from './helpers/memoryDb';

const T = 1_765_000_000_000;
const DEFAULT = 'expo.modules.notifications.actions.DEFAULT';

const response = (actionIdentifier: string, content: Record<string, unknown>) =>
  ({
    actionIdentifier,
    notification: { request: { identifier: 'arrival:다이소', content } },
  }) as unknown as NotificationResponse;

const arrival = { kind: 'arrival', placeId: 'p1', brandIds: [1, 2], brandNorms: ['다이소', '올리브영'], firedAt: T };

describe('boughtActionFrom', () => {
  it('"샀어요" 버튼이면 알림에 실린 브랜드와 알림 키를 돌려준다', () => {
    expect(boughtActionFrom(response(BOUGHT_ACTION, { data: arrival }))).toEqual({
      key: `arrival:다이소@${T}`,
      brandIds: [1, 2],
      brandNorms: ['다이소', '올리브영'],
      firedAt: T,
    });
  });
  it('안드로이드 백그라운드 작업이 받는 가공 전 응답(dataString)도 읽는다', () => {
    const raw = { data: {}, dataString: JSON.stringify(arrival) };
    expect(boughtActionFrom(response(BOUGHT_ACTION, raw))?.brandIds).toEqual([1, 2]);
    expect(boughtActionFrom(response(BOUGHT_ACTION, { dataString: JSON.stringify(arrival) }))?.firedAt).toBe(T);
    expect(boughtActionFrom(response(BOUGHT_ACTION, { dataString: '{깨짐' }))).toBeNull();
  });
  it('알림 본문을 누른 것이면 null', () => {
    expect(boughtActionFrom(response(DEFAULT, { data: arrival }))).toBeNull();
    expect(boughtActionFrom(null)).toBeNull();
  });
  it('도착 알림 data가 온전하지 않으면 null, 배열 안의 엉뚱한 값은 거른다', () => {
    expect(boughtActionFrom(response(BOUGHT_ACTION, { data: { ...arrival, kind: 'other' } }))).toBeNull();
    expect(boughtActionFrom(response(BOUGHT_ACTION, { data: { ...arrival, brandIds: undefined } }))).toBeNull();
    expect(boughtActionFrom(response(BOUGHT_ACTION, { data: { ...arrival, firedAt: '1' } }))).toBeNull();
    const mixed = boughtActionFrom(
      response(BOUGHT_ACTION, { data: { ...arrival, brandIds: [1, '2'], brandNorms: ['다이소', 3] } }),
    );
    expect(mixed).toMatchObject({ brandIds: [1], brandNorms: ['다이소'] });
  });
});

describe('repo.checkBoughtItems', () => {
  const setup = () => {
    const repo = memoryRepo();
    const a = repo.addBrandWithItems('다이소', [{ name: 'a' }, { name: 'b' }], T);
    const o = repo.addBrandWithItems('올리브영', [{ name: 'c' }], T);
    repo.addBrandWithItems('이마트', [{ name: 'd' }], T);
    const norm = (id: number) => repo.getBrand(id)!.normName;
    const action = {
      key: 'k1',
      brandIds: [a.brandId, o.brandId],
      brandNorms: [norm(a.brandId), norm(o.brandId)],
      // 품목 생성 시각은 now + 순번이라 등록 직후보다 조금 뒤에 알림을 띄운 것으로 둔다
      firedAt: T + 5,
    };
    return { repo, a: a.brandId, o: o.brandId, action };
  };

  it('묶음 알림에 실린 브랜드의 남은 품목을 모두 체크하고, 다른 브랜드는 그대로 둔다', () => {
    const { repo, a, action } = setup();
    const [first] = repo.getBrand(a)!.items;
    repo.setItemChecked(first.id, true, T);

    expect(repo.checkBoughtItems(action, T + 10)).toBe(2);

    expect(repo.activeBrands().map((b) => b.name)).toEqual(['이마트']);
    // 먼저 체크해 둔 품목의 체크 시각은 바뀌지 않는다
    expect(repo.getBrand(a)!.items.map((i) => i.checkedAt)).toEqual([T, T + 10]);
    expect(repo.getBrand(a)!.allDoneAt).toBe(T + 10);
  });

  it('알림을 띄운 뒤에 추가한 품목은 체크하지 않는다', () => {
    const { repo, a, action } = setup();
    repo.addItem(a, 'new', T + 6);
    repo.checkBoughtItems(action, T + 10);
    expect(repo.getBrand(a)!.items.find((i) => i.name === 'new')!.checkedAt).toBeNull();
    expect(
      repo
        .activeBrands()
        .map((b) => b.name)
        .sort(),
    ).toEqual(['다이소', '이마트']);
  });

  it('같은 알림의 응답이 다시 와도 처리하지 않는다(다 산 시각·체크를 푼 품목 유지)', () => {
    const { repo, a, action } = setup();
    repo.checkBoughtItems(action, T + 10);
    const [first] = repo.getBrand(a)!.items;
    repo.setItemChecked(first.id, false, T + 20);

    expect(repo.checkBoughtItems(action, T + 30)).toBe(0);
    expect(repo.getBrand(a)!.items[0].checkedAt).toBeNull();
    expect(repo.getBrand(action.brandIds[1])!.allDoneAt).toBe(T + 10);
  });

  it('지운 브랜드는 건너뛰고, 같은 이름으로 다시 만든 브랜드도 건드리지 않는다', () => {
    const { repo, a, action } = setup();
    repo.deleteBrands([a]);
    const again = repo.addBrandWithItems('다이소', [{ name: 'x' }], T - 1);
    expect(again.brandId).not.toBe(a);

    expect(repo.checkBoughtItems(action, T + 10)).toBe(1);
    expect(repo.getBrand(again.brandId)!.items[0].checkedAt).toBeNull();
  });
});
