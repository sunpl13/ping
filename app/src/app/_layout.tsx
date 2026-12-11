// 지오펜스 작업 정의는 가장 먼저 실행돼야 한다(앱이 백그라운드에서 깨어날 때도).
import '@/geofence/native';

import {
  NotoSansKR_400Regular,
  NotoSansKR_500Medium,
  NotoSansKR_700Bold,
} from '@expo-google-fonts/noto-sans-kr';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { getRepo } from '@/db';
import { arrivalPlaceIdFrom, configureNotifications } from '@/notify';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();
configureNotifications();

function useArrivalFromNotification() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const placeId = arrivalPlaceIdFrom(last);
    if (!placeId) return;
    router.push({ pathname: '/arrival/[placeId]', params: { placeId } });
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [last]);
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    NotoSansKR_400Regular,
    NotoSansKR_500Medium,
    NotoSansKR_700Bold,
    SpaceGrotesk_700Bold,
  });
  const ready = fontsLoaded || fontError != null;
  useArrivalFromNotification();

  useEffect(() => {
    getRepo().purgeOldAlerts(Date.now());
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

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
        <Stack.Screen name="arrival/[placeId]" />
        <Stack.Screen name="debug" options={{ headerShown: true, title: '지오펜스 확인' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
