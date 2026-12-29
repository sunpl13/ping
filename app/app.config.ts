import type { ConfigContext, ExpoConfig } from 'expo/config';

// 키는 .env.local(커밋 안 함) 또는 EAS 비밀값으로 넣는다. 레포에 적지 않는다.
const NAVER_MAP_CLIENT_ID = process.env.NAVER_MAP_CLIENT_ID ?? '';
if (!NAVER_MAP_CLIENT_ID) {
  // 빈 키로도 빌드는 되지만 기기에서 지도 인증이 실패한다. EAS 빌드 전에 EAS 환경변수로 넣어야 한다.
  console.warn('[ping] NAVER_MAP_CLIENT_ID가 비어 있습니다. 지도가 뜨지 않습니다.');
}

// AdMob 앱 ID. 값이 없으면 Google이 공개한 샘플 앱 ID를 쓴다(시험판은 테스트 광고만).
const ADMOB_ANDROID_APP_ID = process.env.ADMOB_ANDROID_APP_ID || 'ca-app-pub-3940256099942544~3347511713';
const ADMOB_IOS_APP_ID = process.env.ADMOB_IOS_APP_ID || 'ca-app-pub-3940256099942544~1458002511';

const LOCATION_ALWAYS = '앱을 사용하지 않을 때도 매장 근처에 도착하면 알려 드리기 위해 위치를 사용해요.';
const LOCATION_WHEN_IN_USE = '지도에서 내 주변 매장을 보여 드리려면 위치가 필요해요.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Ping',
  slug: 'ping',
  owner: 'overall',
  extra: {
    ...config.extra,
    eas: { projectId: 'e93de9c6-a15c-4344-9fad-404125a7249c' },
  },
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'ping',
  userInterfaceStyle: 'dark',
  backgroundColor: '#111418',
  ios: {
    icon: './assets/expo.icon',
    bundleIdentifier: 'app.pingnear.ping',
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSLocationWhenInUseUsageDescription: LOCATION_WHEN_IN_USE,
      NSLocationAlwaysAndWhenInUseUsageDescription: LOCATION_ALWAYS,
      NSPhotoLibraryUsageDescription: '사려는 물건 사진을 붙이려면 사진 접근이 필요해요.',
      NSCameraUsageDescription: '사려는 물건을 찍어 두려면 카메라가 필요해요.',
    },
  },
  android: {
    package: 'app.pingnear.ping',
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
    // 마이크는 쓰지 않는다. 다른 모듈이 넣어도 빼낸다.
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
  },
  plugins: [
    'expo-router',
    'expo-dev-client',
    'expo-sqlite',
    ['expo-splash-screen', { backgroundColor: '#111418', image: './assets/images/splash-icon.png', imageWidth: 200 }],
    ['@mj-studio/react-native-naver-map', { client_id: NAVER_MAP_CLIENT_ID }],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: LOCATION_ALWAYS,
        locationAlwaysPermission: LOCATION_ALWAYS,
        locationWhenInUsePermission: LOCATION_WHEN_IN_USE,
        locationFullAccuracyPermission: '매장 근처에 왔는지 정확히 알려면 정확한 위치가 필요해요.',
        motionUsagePermission: false,
        isAndroidBackgroundLocationEnabled: true,
        // 지오펜스만 쓰고 계속 위치를 따라가지 않으므로 포그라운드 서비스는 끈다.
        isAndroidForegroundServiceEnabled: false,
        // 지오펜스(지역 감시)에는 UIBackgroundModes: location이 필요 없다. 켜 두면 App Review 2.5.4 거절 사유가 된다.
        isIosBackgroundLocationEnabled: false,
      },
    ],
    ['expo-notifications', { color: '#C8F25A' }],
    [
      'expo-image-picker',
      {
        photosPermission: '사려는 물건 사진을 붙이려면 사진 접근이 필요해요.',
        cameraPermission: '사려는 물건을 찍어 두려면 카메라가 필요해요.',
        microphonePermission: false,
      },
    ],
    'expo-font',
    [
      'expo-build-properties',
      // 네이버 지도 Android SDK(com.naver.maps:map-sdk)는 Maven Central에 없고 네이버 저장소에만 있다.
      {
        android: {
          extraMavenRepos: ['https://repository.map.naver.com/archive/maven'],
          // AdMob SDK가 끌어오는 옛 WorkManager(2.7)/Room(2.2)은 DB 구현 클래스를 기본 생성자로 만든다.
          // 릴리스 R8(전체 모드)이 그 생성자를 지워 앱이 켜지자마자 죽었다("Failed to create an instance of WorkDatabase").
          extraProguardRules: '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
        },
      },
    ],
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: ADMOB_ANDROID_APP_ID,
        iosAppId: ADMOB_IOS_APP_ID,
        // 비맞춤 광고만 요청하고 ATT 창을 띄우지 않으므로 추적 목적 문구(NSUserTrackingUsageDescription)를 넣지 않는다.
      },
    ],
    // 앱 아이콘 길게 누르기 → "살 것 추가"(iOS 빠른 실행·Android App Shortcut)
    './plugins/withQuickAction',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
});
