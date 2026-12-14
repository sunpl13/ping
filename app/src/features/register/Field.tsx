import { View } from 'react-native';

import { colors, inputText, radius } from '@/theme';

export const inputStyle = { ...inputText, flex: 1, height: '100%' as const };

export function Field({
  children,
  focused,
  height = 52,
}: {
  children: React.ReactNode;
  focused: boolean;
  height?: number;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height,
        paddingLeft: 16,
        paddingRight: 4,
        borderRadius: radius.input,
        backgroundColor: colors.card,
        borderWidth: 1.5,
        borderColor: focused ? colors.lime : 'transparent',
      }}>
      {children}
    </View>
  );
}
