import { type ReactNode, useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { duration } from '@/theme';

import { EASE } from './motion';

/**
 * 메모 카드 뒤집기(spec.md §6-1): 세로축으로 0.44초 동안 뒤집고, 뒷면이 편집 화면이 된다.
 * 앞뒷면 두 장에 rotateY + perspective + backfaceVisibility hidden. 동작 줄이기면 두 면이 서로 겹쳐 바뀐다.
 * [미확인] 안드로이드에서 뒷면이 비치지 않는지 → 그래서 반을 넘기면 안 보이는 면을 opacity 0으로도 숨긴다.
 */
export function FlipCard({
  flipped,
  front,
  back,
  onFlipEnd,
}: {
  flipped: boolean;
  front: ReactNode;
  back: ReactNode;
  onFlipEnd?: (flipped: boolean) => void;
}) {
  const reduced = useReducedMotion();
  const t = useSharedValue(flipped ? 1 : 0);

  useEffect(() => {
    t.set(
      withTiming(flipped ? 1 : 0, { duration: reduced ? duration.check : duration.flip, easing: EASE }, (done) => {
        if (done && onFlipEnd) runOnJS(onFlipEnd)(flipped);
      }),
    );
  }, [flipped, reduced, t, onFlipEnd]);

  const frontStyle = useAnimatedStyle(() => {
    const v = t.get();
    if (reduced) return { opacity: 1 - v, transform: [] };
    return {
      opacity: v < 0.5 ? 1 : 0,
      transform: [{ perspective: 1200 }, { rotateY: `${interpolate(v, [0, 1], [0, 180])}deg` }],
    };
  });
  const backStyle = useAnimatedStyle(() => {
    const v = t.get();
    if (reduced) return { opacity: v, transform: [] };
    return {
      opacity: v >= 0.5 ? 1 : 0,
      transform: [{ perspective: 1200 }, { rotateY: `${interpolate(v, [0, 1], [180, 360])}deg` }],
    };
  });

  // 보이는 면만 레이아웃 높이를 갖도록 안 보이는 면은 absolute로 겹친다.
  return (
    <View>
      <Animated.View
        pointerEvents={flipped ? 'none' : 'auto'}
        style={[
          { backfaceVisibility: 'hidden' },
          flipped && { position: 'absolute', left: 0, right: 0, top: 0 },
          frontStyle,
        ]}>
        {front}
      </Animated.View>
      <Animated.View
        pointerEvents={flipped ? 'auto' : 'none'}
        style={[
          { backfaceVisibility: 'hidden' },
          !flipped && { position: 'absolute', left: 0, right: 0, top: 0 },
          backStyle,
        ]}>
        {back}
      </Animated.View>
    </View>
  );
}
