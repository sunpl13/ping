import { ActivityIndicator, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts, radius, touch } from '@/theme';

import { PressableScale } from './PressableScale';
import { Text } from './text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  size = 'lg',
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  size?: 'lg' | 'md';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const bg = variant === 'primary' ? colors.lime : variant === 'secondary' ? colors.card : 'transparent';
  const fg = variant === 'primary' ? colors.onLime : variant === 'danger' ? colors.danger : colors.text;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        {
          height: size === 'lg' ? 56 : touch.min,
          borderRadius: radius.input,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 16,
          opacity: disabled ? 0.4 : 1,
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderColor: colors.line,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{ fontFamily: fonts.bold, fontSize: size === 'lg' ? 17 : 15 }} color={fg}>
          {label}
        </Text>
      )}
    </PressableScale>
  );
}
