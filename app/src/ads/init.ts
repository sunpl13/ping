import mobileAds, { MaxAdContentRating } from 'react-native-google-mobile-ads';

let started: Promise<unknown> | null = null;

export function initAds() {
  started ??= mobileAds()
    .setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG })
    .then(() => mobileAds().initialize())
    .catch(() => {
      // 광고를 못 띄워도 앱은 그대로 쓴다.
    });
  return started;
}
