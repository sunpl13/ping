import { Platform } from 'react-native';
import { TestIds } from 'react-native-google-mobile-ads';

import { chooseAdUnit } from '@/lib/adUnit';

const pick = (android: string | undefined, ios: string | undefined) => (Platform.OS === 'ios' ? ios : android) || '';

// 개발 빌드·시험판이거나 실제 광고 단위 ID가 없으면 Google 테스트 광고를 쓴다(lib/adUnit.ts).
const TEST_ADS_ONLY = __DEV__ || process.env.EXPO_PUBLIC_TRIAL === '1';

export const AD_UNITS = {
  banner: chooseAdUnit(
    pick(process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID, process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS),
    TestIds.BANNER,
    TEST_ADS_ONLY,
  ),
  native: chooseAdUnit(
    pick(process.env.EXPO_PUBLIC_ADMOB_NATIVE_ANDROID, process.env.EXPO_PUBLIC_ADMOB_NATIVE_IOS),
    TestIds.NATIVE,
    TEST_ADS_ONLY,
  ),
};

/**
 * 광고 요청 옵션. 위치는 넘기지 않는다(설계 문서 7.3). 이 SDK의 요청 옵션에는 위치 항목이 없다.
 * ATT 동의를 받지 않으므로 맞춤 광고는 요청하지 않는다(출시 전 다시 정함).
 */
export const AD_REQUEST = { requestNonPersonalizedAdsOnly: true } as const;
