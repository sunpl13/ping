import * as Haptics from 'expo-haptics';
import { Easing } from 'react-native-reanimated';

import { easeOut } from '@/theme';

// spec.md §10: 곡선 Easing.bezier(0.23, 1, 0.32, 1). transform·opacity만 움직인다.
export const EASE = Easing.bezier(easeOut[0], easeOut[1], easeOut[2], easeOut[3]);

// 진동은 동작 하나에 한 번, 화면 변화와 같은 순간에(spec.md §6-1)
export const haptic = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  select: () => Haptics.selectionAsync().catch(() => {}),
};
