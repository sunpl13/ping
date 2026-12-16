import type { NotificationResponse } from 'expo-notifications';

import { BOUGHT_ACTION, boughtBrandNormsFrom, checkBoughtBrands } from '@/notify/bought';

import { memoryRepo } from './helpers/memoryDb';

const T = 1_765_000_000_000;

const response = (actionIdentifier: string, data: Record<string, unknown>) =>
  ({
    actionIdentifier,
    notification: { request: { identifier: 'n1', content: { data } } },
  }) as unknown as NotificationResponse;

describe('boughtBrandNormsFrom', () => {
  it('"샀어요" 버튼이면 알림에 실린 브랜드를 돌려준다', () => {
    expect(
      boughtBrandNormsFrom(response(BOUGHT_ACTION, { kind: 'arrival', brandNorms: ['다이소', '올리브영'] })),
    ).toEqual(['다이소', '올리브영']);
  });
  it('알림 본문을 누른 것이면 null', () => {
    expect(
      boughtBrandNormsFrom(
        response('expo.modules.notifications.actions.DEFAULT', { kind: 'arrival', brandNorms: ['다이소'] }),
      ),
    ).toBeNull();
    expect(boughtBrandNormsFrom(null)).toBeNull();
  });
  it('data가 이상하면 빈 목록(문자열만 남긴다)', () => {
    expect(boughtBrandNormsFrom(response(BOUGHT_ACTION, { kind: 'arrival' }))).toEqual([]);
    expect(boughtBrandNormsFrom(response(BOUGHT_ACTION, { kind: 'other', brandNorms: ['다이소'] }))).toEqual([]);
    expect(boughtBrandNormsFrom(response(BOUGHT_ACTION, { kind: 'arrival', brandNorms: ['다이소', 3] }))).toEqual([
      '다이소',
    ]);
  });
});

describe('checkBoughtBrands', () => {
  it('묶음 알림에 실린 브랜드의 남은 품목을 모두 체크하고, 다른 브랜드는 그대로 둔다', () => {
    const repo = memoryRepo();
    const a = repo.addBrandWithItems('다이소', [{ name: 'a' }, { name: 'b' }], T);
    repo.addBrandWithItems('올리브영', [{ name: 'c' }], T);
    repo.addBrandWithItems('이마트', [{ name: 'd' }], T);
    const norms = repo
      .listBrands()
      .filter((b) => b.name !== '이마트')
      .map((b) => b.normName);
    // 먼저 하나 체크해 둔 품목의 체크 시각은 바뀌지 않는다
    const [first] = repo.getBrand(a.brandId)!.items;
    repo.setItemChecked(first.id, true, T);

    expect(checkBoughtBrands(repo, norms, T + 10)).toBe(2);

    expect(repo.activeBrands().map((b) => b.name)).toEqual(['이마트']);
    const items = repo.getBrand(a.brandId)!.items;
    expect(items.map((i) => i.checkedAt)).toEqual([T, T + 10]);
  });

  it('이미 지워진 브랜드는 건너뛴다', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addBrandWithItems('다이소', [{ name: 'a' }], T);
    const norm = repo.getBrand(brandId)!.normName;
    repo.deleteBrands([brandId]);
    expect(checkBoughtBrands(repo, [norm, '없는브랜드'], T)).toBe(0);
    expect(repo.listBrands()).toHaveLength(0);
  });
});
