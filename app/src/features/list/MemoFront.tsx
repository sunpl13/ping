import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { getRepo } from '@/db';
import { formatDistance } from '@/lib/geo';
import { branchName } from '@/places/groups';
import { requestBrand } from '@/places/brandRequest';
import { dataChanged } from '@/store/actions';
import { useUi } from '@/store/ui';
import { colors, duration, radius } from '@/theme';
import { Badge, CheckRow, DashedDivider } from '@/ui/Checkbox';
import { haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

import type { ListRow } from './model';

/** 메모지 한 장에 브랜드별로 묶은 체크리스트(design.md §3) */
export function MemoFront({
  rows,
  summary,
  placesLoaded,
}: {
  rows: ListRow[];
  summary: { total: number; bought: number };
  placesLoaded: boolean;
}) {
  const showToast = useUi((s) => s.showToast);

  const ask = async (name: string) => {
    const r = await requestBrand(name);
    if (r === 'failed') showToast({ text: '요청을 보내지 못했어요. 잠시 뒤 다시 해 주세요', kind: 'info' });
    else showToast({ text: '요청을 보냈어요', kind: 'success' });
  };

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius.card, padding: 16 }}>
      {rows.map((row, idx) => (
        <View key={row.brand.id}>
          {idx > 0 ? <DashedDivider /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityHint="품목 편집"
            onPress={() => router.push({ pathname: '/brand/[id]', params: { id: String(row.brand.id) } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
            <Text variant="bodyBold">{row.brand.name}</Text>
            {row.done ? (
              <Animated.View entering={FadeIn.duration(duration.check)}>
                <Badge label="다 샀어요" />
              </Animated.View>
            ) : null}
            <View style={{ flex: 1 }} />
            {row.nearest ? (
              <Text variant="caption" color={colors.sub}>
                {/* 특정 장소는 브랜드 이름이 곧 장소 이름이라 거리만 보여 준다 */}
                {row.brand.place ? null : `${branchName(row.nearest.place.name, row.brand.name)} `}
                <Text variant="number" color={colors.lime} style={{ fontSize: 13 }}>
                  {formatDistance(row.nearest.d)}
                </Text>
              </Text>
            ) : placesLoaded ? (
              <Text variant="caption" color={colors.dim}>
                근처 매장 없음
              </Text>
            ) : null}
          </Pressable>
          {row.brand.items.map((item) => (
            <CheckRow
              key={item.id}
              label={item.name}
              checked={item.checkedAt != null}
              photoUri={item.photoUri}
              onToggle={(next) => {
                const r = getRepo().setItemChecked(item.id, next, Date.now());
                if (r?.brandDone) haptic.success();
                // 다 샀거나 다시 살 것이 생기면 지오펜스를 다시 맞춘다
                dataChanged({ sync: r != null && (r.brandDone || row.done) });
              }}
            />
          ))}
          {!row.nearest && placesLoaded && !row.done ? (
            <Pressable
              onPress={() => ask(row.brand.name)}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text variant="caption" color={colors.sub}>
                근처에서 &apos;{row.brand.name}&apos; 매장을 찾지 못했어요 ·{' '}
                <Text variant="caption" color={colors.lime}>
                  이 브랜드도 추가해 주세요
                </Text>
              </Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      <DashedDivider />
      <Text variant="caption" color={colors.sub} style={{ textAlign: 'right' }}>
        {summary.total}개 중 {summary.bought}개 샀어요
      </Text>
    </View>
  );
}
