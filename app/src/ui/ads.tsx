import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import {
  BannerAd,
  BannerAdSize,
  NativeAd,
  NativeAdView,
  NativeAsset,
  NativeAssetType,
} from 'react-native-google-mobile-ads';

import { AD_REQUEST, AD_UNITS } from '@/ads/config';
import { colors, fonts, radius } from '@/theme';

import { Text } from './text';

/** 등록 화면 하단 배너(spec.md §8). 입력을 가리는 전면 광고는 쓰지 않는다. */
export function AdBanner({ placement }: { placement: 'register' }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <View testID={`ad-${placement}`} style={{ alignItems: 'center', minHeight: 50 }}>
      <BannerAd
        unitId={AD_UNITS.banner}
        size={BannerAdSize.BANNER}
        requestOptions={AD_REQUEST}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}

/**
 * 광고 카드(네이티브 광고): 도착 화면, 지도 시트 상세. [미확인] RN 0.88에서 네이티브 광고가 도는지 → 실패하면 배너로 대신한다.
 */
export function AdNativeCard({ placement }: { placement: 'arrival' | 'place' }) {
  const [ad, setAd] = useState<NativeAd | null>(null);
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let loaded: NativeAd | null = null;
    NativeAd.createForAdRequest(AD_UNITS.native, AD_REQUEST)
      .then((a) => {
        loaded = a;
        if (alive) setAd(a);
        else a.destroy();
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      loaded?.destroy();
    };
  }, []);

  if (failed) {
    if (fallbackFailed) return null;
    return (
      <View testID={`ad-${placement}`} style={{ alignItems: 'center' }}>
        <BannerAd
          unitId={AD_UNITS.banner}
          size={BannerAdSize.MEDIUM_RECTANGLE}
          requestOptions={AD_REQUEST}
          onAdFailedToLoad={() => setFallbackFailed(true)}
        />
      </View>
    );
  }
  if (!ad) return null;

  return (
    <NativeAdView
      nativeAd={ad}
      testID={`ad-${placement}`}
      style={{ borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ borderRadius: 4, borderWidth: 1, borderColor: colors.dim, paddingHorizontal: 4 }}>
          <Text variant="caption" color={colors.dim} style={{ fontSize: 11 }}>
            광고
          </Text>
        </View>
        {ad.advertiser ? (
          <NativeAsset assetType={NativeAssetType.ADVERTISER}>
            <Text variant="caption" color={colors.sub}>
              {ad.advertiser}
            </Text>
          </NativeAsset>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {ad.icon ? (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: ad.icon.url }} style={{ width: 44, height: 44, borderRadius: 8 }} />
          </NativeAsset>
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text variant="bodyBold">{ad.headline}</Text>
          </NativeAsset>
          <NativeAsset assetType={NativeAssetType.BODY}>
            <Text variant="caption" color={colors.sub} numberOfLines={2}>
              {ad.body}
            </Text>
          </NativeAsset>
        </View>
      </View>
      {ad.callToAction ? (
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <Text
            style={{
              fontFamily: fonts.bold,
              textAlign: 'center',
              paddingVertical: 12,
              borderRadius: radius.input,
              backgroundColor: colors.card,
              overflow: 'hidden',
            }}>
            {ad.callToAction}
          </Text>
        </NativeAsset>
      ) : null}
    </NativeAdView>
  );
}
