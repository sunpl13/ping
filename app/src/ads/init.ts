import mobileAds, { MaxAdContentRating } from 'react-native-google-mobile-ads';

let started: Promise<unknown> | null = null;

export function initAds() {
  // 4+ 앱이라 광고 수위는 G까지. 앱 단위 식별자(Publisher first-party ID)도 쓰지 않는다(App Store 개인정보 답변과 맞춤).
  started ??= mobileAds()
    .setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.G })
    .then(() => mobileAds().setPublisherFirstPartyIdEnabled(false))
    .then(() => mobileAds().initialize())
    .catch(() => {
      // 광고를 못 띄워도 앱은 그대로 쓴다.
    });
  return started;
}
