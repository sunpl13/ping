// E2E 웹 빌드 전용 react-native-google-mobile-ads 가짜. 광고 자리만 그린다.
import type { ReactNode } from 'react';
import { View } from 'react-native';

export const TestIds = { BANNER: 'test-banner', NATIVE: 'test-native' };
export const MaxAdContentRating = { G: 'G', PG: 'PG', T: 'T', MA: 'MA' };
export const BannerAdSize = { BANNER: 'BANNER', MEDIUM_RECTANGLE: 'MEDIUM_RECTANGLE' };
export const NativeAssetType = {
  ADVERTISER: 'advertiser',
  ICON: 'icon',
  HEADLINE: 'headline',
  BODY: 'body',
  CALL_TO_ACTION: 'callToAction',
};

const ads = {
  setRequestConfiguration: async () => {},
  setPublisherFirstPartyIdEnabled: async () => {},
  initialize: async () => [],
};
export default function mobileAds() {
  return ads;
}

export function BannerAd() {
  return <View testID="fake-banner-ad" style={{ height: 50 }} />;
}

// 네이티브 광고는 웹에 없다. 앱처럼 배너로 대신하는 길을 탄다.
export class NativeAd {
  static createForAdRequest(): Promise<NativeAd> {
    return Promise.reject(new Error('웹에는 네이티브 광고가 없어요'));
  }
  destroy() {}
}
export function NativeAdView({ children }: { children?: ReactNode }) {
  return <View>{children}</View>;
}
export function NativeAsset({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}
