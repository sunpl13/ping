import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';

import { colors, duration, fonts, radius } from '@/theme';
import { haptic } from '@/ui/motion';

// 선택 칸이 옆으로 미끄러진다. 칸 너비는 같으므로 위치(translateX)만 바꾼다. 글자색은 함께 바뀐다.
const SEGMENT_EASE = cubicBezier(0.77, 0, 0.175, 1);

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const reduced = useReducedMotion();
  const [segW, setSegW] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const ms = duration.segment;
  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setSegW((e.nativeEvent.layout.width - 8) / options.length)}
      style={{ flexDirection: 'row', backgroundColor: colors.bg, borderRadius: radius.input, padding: 4 }}>
      {segW ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: 4,
            width: segW,
            borderRadius: 10,
            backgroundColor: colors.lime,
            transform: [{ translateX: index * segW }],
            // 동작 줄이기면 미끄러지지 않고 바로 옮긴다
            transitionProperty: 'transform',
            transitionDuration: reduced ? 0 : ms,
            transitionTimingFunction: SEGMENT_EASE,
          }}
        />
      ) : null}
      {options.map((o, i) => {
        const on = i === index;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(o.value);
            }}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              // 너비를 재기 전에는 칸 배경으로 선택을 보인다
              backgroundColor: on && !segW ? colors.lime : 'transparent',
            }}>
            <Animated.Text
              style={{
                fontFamily: fonts.bold,
                fontSize: 15,
                lineHeight: 22,
                color: on ? colors.onLime : colors.sub,
                transitionProperty: 'color',
                transitionDuration: ms,
                transitionTimingFunction: SEGMENT_EASE,
              }}>
              {o.label}
            </Animated.Text>
          </Pressable>
        );
      })}
    </View>
  );
}
