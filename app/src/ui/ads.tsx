import { View } from 'react-native';

import { colors } from '@/theme';

import { Text } from './text';

// 광고 자리. 실제 AdMob 연결은 단계 6에서 바꾼다.
export function AdBanner({ placement }: { placement: 'register' }) {
  return (
    <View
      accessibilityLabel="광고"
      testID={`ad-${placement}`}
      style={{
        height: 50,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.line,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
      }}>
      <Text variant="caption" color={colors.dim}>
        광고
      </Text>
    </View>
  );
}

export function AdNativeCard({ placement }: { placement: 'arrival' }) {
  return (
    <View
      accessibilityLabel="광고"
      testID={`ad-${placement}`}
      style={{ minHeight: 120, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 6 }}>
      <Text variant="caption" color={colors.dim}>
        광고
      </Text>
    </View>
  );
}
