import { Pressable, View } from 'react-native';

import { colors } from '@/theme';

import { Text } from './text';

/** 화면 위 안내 띠(위치 거부·인터넷 끊김) */
export function Strip({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        minHeight: 44,
        backgroundColor: colors.card,
        borderBottomWidth: 1,
        borderColor: colors.line,
      }}>
      <Text variant="caption" style={{ flex: 1 }}>
        {text}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text variant="caption" color={colors.lime}>
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
