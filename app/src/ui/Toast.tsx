import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  runOnJS,
  SlideInDown,
  SlideOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUi } from '@/store/ui';
import { colors, duration, fonts, radius } from '@/theme';

import { EASE, haptic } from './motion';
import { PressableScale } from './PressableScale';
import { Text } from './text';

const VISIBLE_MS = 3000;
// 하단 탭 위에 뜨도록 띄운다(탭이 없는 화면에서도 같은 높이)
const TAB_BAR_H = 56;

/**
 * 앱 전체에 하나. 아래에서 올라오고(0.26초) 3초 뒤 내려간다. 아래로 밀어 닫을 수 있다(spec.md §6-1).
 * 동작 줄이기면 나타났다 사라지기만 한다.
 */
export function ToastHost() {
  const toast = useUi((s) => s.toast);
  const hide = useUi((s) => s.hideToast);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const dy = useSharedValue(0);
  const [kb, setKb] = useState(0);
  useEffect(() => {
    // iOS는 키보드가 올라오기 시작할 때 맞춘다. 안드로이드는 창이 줄어들면(adjustResize) 키보드 높이를 더하지 않는다.
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setKb(ios ? e.endCoordinates.height : 0),
    );
    const hideSub = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(0));
    return () => {
      show.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    dy.set(0);
    if (toast.kind === 'success') haptic.success();
    const t = setTimeout(() => hide(toast.id), VISIBLE_MS);
    return () => clearTimeout(t);
  }, [toast, hide, dy]);

  const id = toast?.id ?? -1;
  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((e) => {
      dy.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > 30 || e.velocityY > 500) runOnJS(hide)(id);
      else dy.set(withTiming(0, { duration: duration.press, easing: EASE }));
    });
  const drag = useAnimatedStyle(() => ({ transform: [{ translateY: dy.get() }] }));

  if (!toast) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 16, right: 16, bottom: kb > 0 ? kb + 12 : insets.bottom + TAB_BAR_H + 12 }}>
      <GestureDetector gesture={pan}>
        <Animated.View
          key={toast.id}
          entering={reduced ? FadeIn.duration(duration.toastIn) : SlideInDown.duration(duration.toastIn).easing(EASE)}
          exiting={
            reduced ? FadeOut.duration(duration.toastOut) : SlideOutDown.duration(duration.toastOut).easing(EASE)
          }
          accessibilityLiveRegion="polite"
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              minHeight: 52,
              paddingLeft: 16,
              paddingRight: 8,
              borderRadius: radius.input,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.line,
            },
            drag,
          ]}>
          <Text variant="bodyBold" style={{ flex: 1 }}>
            {toast.text}
          </Text>
          {toast.actionLabel && toast.href ? (
            <PressableScale
              accessibilityRole="button"
              onPress={() => {
                hide(toast.id);
                router.push(toast.href as never);
              }}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text style={{ fontFamily: fonts.bold }} color={colors.lime}>
                {toast.actionLabel}
              </Text>
            </PressableScale>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
