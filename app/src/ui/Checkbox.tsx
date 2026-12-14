import { useEffect } from 'react';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { colors, duration, radius } from '@/theme';

import { CheckPath } from './icons';
import { EASE, haptic } from './motion';
import { Text } from './text';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const PATH_LEN = 24;

/**
 * 품목 체크(spec.md §6-1): 상자가 0.88배로 작아졌다가 라임으로 차오르고, 체크가 그려지고,
 * 품목 이름에 줄이 왼쪽에서 오른쪽으로 그어진다(0.2초). 동작 줄이기면 크기 변화 없이 색과 줄만.
 */
export function CheckRow({
  label,
  checked,
  onToggle,
  photoUri,
  shape = 'square',
}: {
  label: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
  photoUri?: string | null;
  shape?: 'square' | 'circle';
}) {
  const reduced = useReducedMotion();
  const p = useSharedValue(checked ? 1 : 0);
  const scale = useSharedValue(1);

  useEffect(() => {
    p.set(withTiming(checked ? 1 : 0, { duration: duration.check, easing: EASE }));
  }, [checked, p]);

  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(p.get(), [0, 1], ['transparent', colors.lime]),
    borderColor: interpolateColor(p.get(), [0, 1], [colors.dim, colors.lime]),
    transform: [{ scale: scale.get() }],
  }));
  const strike = useAnimatedStyle(() => ({ transform: [{ scaleX: p.get() }] }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: PATH_LEN * (1 - p.get()) }));

  const toggle = () => {
    const next = !checked;
    if (!reduced && next) {
      scale.set(
        withSequence(
          withTiming(0.88, { duration: 60 }),
          withTiming(1, { duration: duration.check - 60, easing: EASE }),
        ),
      );
    }
    haptic.light();
    onToggle(next);
  };

  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <Animated.View
        style={[
          {
            width: 22,
            height: 22,
            borderRadius: shape === 'circle' ? 11 : radius.checkbox,
            borderWidth: 1.8,
            alignItems: 'center',
            justifyContent: 'center',
          },
          box,
        ]}>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
          <AnimatedPath
            d={CheckPath}
            stroke={colors.onLime}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={PATH_LEN}
            animatedProps={checkProps}
          />
        </Svg>
      </Animated.View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <View style={{ alignSelf: 'flex-start' }}>
          <Text color={checked ? colors.dim : colors.text}>{label}</Text>
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: 0,
                right: 0,
                top: '55%',
                height: 1.5,
                backgroundColor: colors.dim,
                transformOrigin: 'left',
              },
              strike,
            ]}
          />
        </View>
      </View>
      {photoUri ? (
        <Image source={{ uri: photoUri }} contentFit="cover" style={{ width: 36, height: 36, borderRadius: 8 }} />
      ) : null}
    </Pressable>
  );
}

/** 편집 모드 선택 동그라미 */
export function SelectCircle({ selected }: { selected: boolean }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 1.8,
        borderColor: selected ? colors.lime : colors.dim,
        backgroundColor: selected ? colors.lime : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {selected ? (
        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
          <Path d={CheckPath} stroke={colors.onLime} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );
}

export function DashedDivider() {
  return (
    <View style={{ borderBottomWidth: 1.5, borderStyle: 'dashed', borderColor: colors.line, marginVertical: 8 }} />
  );
}

export function Badge({ label }: { label: string }) {
  return (
    <View style={{ backgroundColor: colors.lime, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text variant="caption" color={colors.onLime} style={{ fontSize: 12 }}>
        {label}
      </Text>
    </View>
  );
}
