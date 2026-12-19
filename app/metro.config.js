// Learn more https://docs.expo.dev/guides/customizing-metro/
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// E2E(Playwright) 웹 빌드에서만 켠다. PING_E2E=1 이 아니면 기본 설정 그대로라 iOS·Android 빌드에는 영향이 없다.
// 네이버 지도·광고·지오펜스처럼 웹에 없는 네이티브 모듈을 e2e/web-mocks 의 가짜로 바꾼다.
if (process.env.PING_E2E === '1') {
  const mocks = path.join(__dirname, 'e2e', 'web-mocks');
  const MOCKED = {
    '@mj-studio/react-native-naver-map': 'naver-map.tsx',
    'react-native-google-mobile-ads': 'google-mobile-ads.tsx',
    '@gorhom/bottom-sheet': 'bottom-sheet.tsx',
    'expo-location': 'expo-location.ts',
    'expo-task-manager': 'expo-task-manager.ts',
    'expo-notifications': 'expo-notifications.ts',
    'expo-image-picker': 'expo-image-picker.ts',
    'expo-file-system': 'expo-file-system.ts',
    'expo-clipboard': 'expo-clipboard.ts',
    'expo-haptics': 'expo-haptics.ts',
  };

  // expo-sqlite 웹은 wa-sqlite(wasm)를 쓴다.
  config.resolver.assetExts.push('wasm');

  // react-native-web 의 일부 export 를 바꾼다. 앱 코드는 babel 이 react-native-web/dist/exports/<이름> 으로 바로 가져오므로
  // 이름이 아니라 해석된 경로로 고른다. 감싼 파일 자신은 원본을 가져와야 하므로 mocks 안에서 온 요청은 건드리지 않는다.
  const RNW_OVERRIDES = {
    // Alert.alert 가 아무것도 하지 않는다 → 버튼을 누를 수 있는 대화상자
    Alert: 'alert.ts',
    // accessibilityState·accessibilityValue 를 DOM 에 옮기지 않는다 → aria-* 로 옮기는 View
    View: 'rnw-view.js',
  };
  const rnwExport = (filePath) => {
    const m = /react-native-web[\\/]dist[\\/](?:cjs[\\/])?exports[\\/]([^\\/]+)[\\/]index\.js$/.exec(filePath);
    return m ? m[1] : null;
  };

  const upstream = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === 'web' && MOCKED[moduleName]) {
      return { type: 'sourceFile', filePath: path.join(mocks, MOCKED[moduleName]) };
    }
    const resolved = (upstream ?? context.resolveRequest)(context, moduleName, platform);
    if (platform === 'web' && resolved.type === 'sourceFile' && !context.originModulePath.startsWith(mocks)) {
      const override = RNW_OVERRIDES[rnwExport(resolved.filePath)];
      if (override) return { type: 'sourceFile', filePath: path.join(mocks, override) };
    }
    return resolved;
  };
}

module.exports = config;
