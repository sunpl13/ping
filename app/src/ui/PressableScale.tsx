import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { duration } from '@/theme';

import { EASE } from './motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// 손가락을 대는 순간 0.97배, 떼면 돌아온다(0.12초). 동작 줄이기면 눌림 없음.
export function PressableScale({
  style,
  scaleTo = 0.97,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const reduced = useReducedMotion();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        if (!reduced) s.set(withTiming(scaleTo, { duration: duration.press, easing: EASE }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withTiming(1, { duration: duration.press, easing: EASE }));
        onPressOut?.(e);
      }}
      style={[style, anim]}
    />
  );
}
