import { NotoSansKR_400Regular, NotoSansKR_500Medium, NotoSansKR_700Bold } from '@expo-google-fonts/noto-sans-kr';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { initAds } from '@/ads/init';
import { getRepo } from '@/db';
import { flushMetrics, track } from '@/metrics';
import { arrivalPlaceIdFrom, configureNotifications } from '@/notify';
import { handleBoughtResponse } from '@/notify/boughtTask';
import { colors } from '@/theme';
import { AnimatedSplash } from '@/ui/AnimatedSplash';
import { ToastHost } from '@/ui/Toast';

SplashScreen.preventAutoHideAsync();
configureNotifications();

// 알림을 눌러 앱을 열면 도착 화면으로 간다. 내비게이터가 붙은 뒤(ready)에만 이동하고, 이동한 뒤에 지운다.
// "샀어요" 버튼이면 이동하지 않고 체크만 한다(iOS는 버튼이 앱을 열어서 여기로 온다).
function useArrivalFromNotification(ready: boolean) {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (handleBoughtResponse(last)) return;
    if (!ready) return;
    const placeId = arrivalPlaceIdFrom(last);
    if (!placeId) return;
    const t = setTimeout(() => {
      try {
        router.push({ pathname: '/arrival/[placeId]', params: { placeId } });
        Notifications.clearLastNotificationResponseAsync().catch(() => {});
      } catch {
        // 아직 붙지 않았으면 다음 렌더에서 다시 시도한다.
      }
    }, 0);
    return () => clearTimeout(t);
  }, [last, ready]);
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    NotoSansKR_400Regular,
    NotoSansKR_500Medium,
    NotoSansKR_700Bold,
    SpaceGrotesk_700Bold,
  });
  const ready = fontsLoaded || fontError != null;
  useArrivalFromNotification(ready);

  useEffect(() => {
    const repo = getRepo();
    repo.purgeOldAlerts(Date.now());
    initAds();
    // 앱 사용 단계 익명 집계: 처음 연 기기를 세고, 쌓인 기록을 앱이 켜질 때마다 보낸다
    track(repo, 'first_open');
    void flushMetrics(repo);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void flushMetrics(getRepo());
    });
    return () => sub.remove();
  }, []);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding/[step]" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="register" options={{ presentation: 'modal' }} />
        <Stack.Screen name="arrival/[placeId]" />
        <Stack.Screen name="brand/[id]" />
        <Stack.Screen name="terms/[kind]" />
        <Stack.Screen name="request" options={{ presentation: 'modal' }} />
        <Stack.Screen name="debug" options={{ headerShown: true, title: '지오펜스 확인' }} />
      </Stack>
      <ToastHost />
      {/* 네이티브 스플래시는 AnimatedSplash가 같은 그림을 그린 뒤에 내린다 */}
      <AnimatedSplash />
    </GestureHandlerRootView>
  );
}
