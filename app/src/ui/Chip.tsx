import { useEffect } from 'react';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, duration, fonts, noFontPadding } from '@/theme';

import { EASE } from './motion';
import { PressableScale } from './PressableScale';

/** 추천 칩: 누르면 라임색으로 차오른다(spec.md §6-1). 색 변화라 동작 줄이기에서도 그대로 둔다. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const p = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(selected ? 1 : 0, { duration: duration.check, easing: EASE }));
  }, [selected, p]);
  const bg = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(p.get(), [0, 1], [colors.card, colors.lime]),
    borderColor: interpolateColor(p.get(), [0, 1], [colors.line, colors.lime]),
  }));
  const fg = useAnimatedStyle(() => ({ color: interpolateColor(p.get(), [0, 1], [colors.text, colors.onLime]) }));
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={{ borderRadius: 999, minHeight: 44, justifyContent: 'center' }}>
      <Animated.View
        style={[
          { height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', borderWidth: 1 },
          bg,
        ]}>
        <Animated.Text style={[{ fontFamily: fonts.medium, fontSize: 14, ...noFontPadding }, fg]}>{label}</Animated.Text>
      </Animated.View>
    </PressableScale>
  );
}
