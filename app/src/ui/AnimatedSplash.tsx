import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/theme';

import { EASE } from './motion';

// 네이티브 스플래시(app.config.ts의 expo-splash-screen)와 같은 그림·크기·위치로 이어 받아 움직인다.
// SIZE는 app.config.ts의 imageWidth와 같아야 한다.
const SIZE = 200;
// 책갈피 구멍 중심(1024 캔버스 기준 424, 381)
const HOLE = { x: (424 / 1024) * SIZE, y: (381 / 1024) * SIZE };
const RING = 28;

function Ring({ delay, reduced }: { delay: number; reduced: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduced) p.set(withDelay(delay, withTiming(1, { duration: 700, easing: EASE })));
  }, [delay, p, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: p.get() === 0 ? 0 : 0.7 * (1 - p.get()),
    transform: [{ scale: 0.3 + p.get() * 4.5 }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.ring, style]} />;
}

/** 앱 첫 화면 위에 덮였다가 "핑" 하고 사라진다. 끝나면 스스로 빠진다. */
export function AnimatedSplash() {
  const reduced = useReducedMotion();
  const [done, setDone] = useState(false);
  const fade = useSharedValue(1);
  const pop = useSharedValue(1);

  const start = () => {
    // 같은 그림이 그려진 뒤에 네이티브 스플래시를 내려야 깜빡이지 않는다.
    SplashScreen.hideAsync().catch(() => {});
    const finish = () => setDone(true);
    if (reduced) {
      fade.set(withTiming(0, { duration: 200 }, (ok) => ok && runOnJS(finish)()));
      return;
    }
    pop.set(withDelay(120, withSequence(withSpring(1.08, { duration: 220 }), withSpring(1, { duration: 260 }))));
    fade.set(withDelay(650, withTiming(0, { duration: 280, easing: EASE }, (ok) => ok && runOnJS(finish)())));
  };

  const root = useAnimatedStyle(() => ({ opacity: fade.get() }));
  const mark = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() * (1 + (1 - fade.get()) * 0.12) }] }));

  if (done) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, root]}>
      <Animated.View style={[styles.mark, mark]} onLayout={start}>
        <Ring delay={80} reduced={reduced} />
        <Ring delay={260} reduced={reduced} />
        <Animated.Image source={require('../../assets/images/splash-icon.png')} style={styles.image} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  mark: { width: SIZE, height: SIZE },
  image: { width: SIZE, height: SIZE },
  ring: {
    position: 'absolute',
    left: HOLE.x - RING / 2,
    top: HOLE.y - RING / 2,
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 2,
    borderColor: colors.lime,
  },
});
