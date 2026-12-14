import { Pressable, View } from 'react-native';
import Animated, { FadeInLeft, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { formatDistance } from '@/lib/geo';
import { colors, duration, radius } from '@/theme';
import { SelectCircle } from '@/ui/Checkbox';
import { EASE } from '@/ui/motion';
import { Text } from '@/ui/text';

import type { ListRow } from './model';

/** 편집 면: 선택 동그라미, 전체 선택, 삭제 N */
export function MemoBack({
  rows,
  selected,
  onToggle,
  showCircles,
}: {
  rows: ListRow[];
  selected: Set<number>;
  onToggle: (id: number) => void;
  showCircles: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius.card, paddingVertical: 8 }}>
      {rows.map((row) => {
        const on = selected.has(row.brand.id);
        return (
          <Animated.View
            key={row.brand.id}
            exiting={reduced ? undefined : FadeOut.duration(duration.listRemove)}
            layout={reduced ? undefined : LinearTransition.duration(duration.listRemove).easing(EASE)}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={row.brand.name}
              onPress={() => onToggle(row.brand.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16 }}>
              {showCircles ? (
                <Animated.View entering={reduced ? undefined : FadeInLeft.duration(200).easing(EASE)}>
                  <SelectCircle selected={on} />
                </Animated.View>
              ) : (
                <View style={{ width: 22 }} />
              )}
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                  <Text variant="bodyBold">{row.brand.name}</Text>
                  {row.nearest ? (
                    <Text variant="number" color={colors.lime} style={{ fontSize: 13 }}>
                      {formatDistance(row.nearest.d)}
                    </Text>
                  ) : null}
                </View>
                <Text variant="caption" color={colors.sub} numberOfLines={1}>
                  {row.brand.items.map((i) => i.name).join(' · ')}
                </Text>
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}
