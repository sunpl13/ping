import { colors, fonts } from '@/theme';

import { Text } from './text';

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <Text style={{ fontFamily: fonts.number, fontSize: size, lineHeight: size * 1.2 }} accessibilityLabel="Ping">
      ping
      <Text style={{ fontFamily: fonts.number, fontSize: size }} color={colors.lime}>
        .
      </Text>
    </Text>
  );
}
