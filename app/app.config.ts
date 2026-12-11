import type { ConfigContext, ExpoConfig } from 'expo/config';

// 키는 .env.local(커밋 안 함) 또는 EAS 비밀값으로 넣는다. 레포에 적지 않는다.
const NAVER_MAP_CLIENT_ID = process.env.NAVER_MAP_CLIENT_ID ?? '';

const LOCATION_ALWAYS = '매장 근처를 지날 때 알려 드리려면 위치가 필요해요. 앱을 닫아도 알림을 받으려면 "항상 허용"을 골라 주세요.';
const LOCATION_WHEN_IN_USE = '지도에서 내 주변 매장을 보여 드리려면 위치가 필요해요.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Ping',
  slug: 'ping',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'ping',
  userInterfaceStyle: 'dark',
  backgroundColor: '#111418',
  ios: {
    icon: './assets/expo.icon',
    bundleIdentifier: 'com.sooplive.ping',
    supportsTablet: false,
    infoPlist: {
      NSLocationWhenInUseUsageDescription: LOCATION_WHEN_IN_USE,
      NSLocationAlwaysAndWhenInUseUsageDescription: LOCATION_ALWAYS,
      NSPhotoLibraryUsageDescription: '사려는 물건 사진을 붙이려면 사진 접근이 필요해요.',
      NSCameraUsageDescription: '사려는 물건을 찍어 두려면 카메라가 필요해요.',
    },
  },
  android: {
    package: 'com.sooplive.ping',
    adaptiveIcon: {
      backgroundColor: '#111418',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: [
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.POST_NOTIFICATIONS',
    ],
  },
  plugins: [
    'expo-router',
    'expo-dev-client',
    'expo-sqlite',
    [
      'expo-splash-screen',
      { backgroundColor: '#111418', image: './assets/images/splash-icon.png', imageWidth: 76 },
    ],
    ['@mj-studio/react-native-naver-map', { client_id: NAVER_MAP_CLIENT_ID }],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: LOCATION_ALWAYS,
        locationWhenInUsePermission: LOCATION_WHEN_IN_USE,
        isAndroidBackgroundLocationEnabled: true,
        isIosBackgroundLocationEnabled: true,
      },
    ],
    ['expo-notifications', { color: '#C8F25A' }],
    [
      'expo-image-picker',
      {
        photosPermission: '사려는 물건 사진을 붙이려면 사진 접근이 필요해요.',
        cameraPermission: '사려는 물건을 찍어 두려면 카메라가 필요해요.',
      },
    ],
    'expo-font',
    'expo-build-properties',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  },
});
