// E2E 웹 빌드 전용 네이버 지도 가짜. 지도 대신 빈 판을 그리고, 마커는 캡션 이름의 버튼으로 그린다.
// 지도 빈 곳 누르기는 "지도 빈 곳" 버튼으로 흉내 낸다.
import { forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export type NaverMapViewRef = { animateCameraTo: (c: unknown) => void };

export const NaverMapView = forwardRef<
  NaverMapViewRef,
  { style?: StyleProp<ViewStyle>; children?: ReactNode; onTapMap?: () => void; isLiteModeEnabled?: boolean }
>(function NaverMapView({ style, children, onTapMap }, ref) {
  useImperativeHandle(ref, () => ({ animateCameraTo: () => {} }), []);
  return (
    <View testID="naver-map" style={[{ backgroundColor: '#1b2027' }, style]}>
      {onTapMap ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="지도 빈 곳"
          onPress={onTapMap}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}
      <View style={{ position: 'absolute', top: 120, left: 16, gap: 4 }}>{children}</View>
    </View>
  );
});

export function NaverMapMarkerOverlay({
  caption,
  onTap,
}: {
  caption?: { text?: string };
  onTap?: () => void;
  [k: string]: unknown;
}) {
  if (!onTap) return <View testID="map-marker" />;
  return (
    <Pressable
      testID="map-marker"
      accessibilityRole="button"
      accessibilityLabel={`지도 핀 ${caption?.text ?? ''}`.trim()}
      onPress={onTap}
      style={{ padding: 4, backgroundColor: '#2a313b', borderRadius: 6, alignSelf: 'flex-start' }}>
      <Text style={{ color: '#fff' }}>{caption?.text}</Text>
    </Pressable>
  );
}

export function NaverMapCircleOverlay({ radius }: { radius?: number; [k: string]: unknown }) {
  return <View testID="map-circle" accessibilityLabel={`반경 원 ${radius}m`} />;
}
