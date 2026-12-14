import { Image } from 'expo-image';
import { Pressable, TextInput, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  LinearTransition,
  SlideOutRight,
  useReducedMotion,
} from 'react-native-reanimated';

import { colors, duration, radius } from '@/theme';
import { CameraIcon, CloseIcon, PlusIcon } from '@/ui/icons';
import { EASE } from '@/ui/motion';
import { Text } from '@/ui/text';

import { Field, inputStyle } from './Field';

export type Row = { key: number; text: string; photoUri: string | null };

/** "무엇을 살까요?" 섹션: 품목 줄, 사진 버튼, 줄 삭제, 품목 추가 */
export function ItemRows({
  rows,
  focused,
  setFocused,
  setRow,
  attachPhoto,
  removeRow,
  addRow,
}: {
  rows: Row[];
  focused: string | null;
  setFocused: (f: string | null) => void;
  setRow: (key: number, patch: Partial<Row>) => void;
  attachPhoto: (key: number) => void;
  removeRow: (key: number) => void;
  addRow: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <View style={{ gap: 10 }}>
      <Text variant="bodyBold" style={{ fontSize: 14 }}>
        무엇을 살까요?
      </Text>
      {rows.map((row, i) => (
        <Animated.View
          key={row.key}
          entering={reduced ? FadeIn.duration(duration.rowIn) : FadeInUp.duration(duration.rowIn).easing(EASE)}
          exiting={
            reduced ? FadeOut.duration(duration.toastOut) : SlideOutRight.duration(duration.toastOut).easing(EASE)
          }
          layout={reduced ? undefined : LinearTransition.duration(duration.listRemove).easing(EASE)}>
          <Field focused={focused === `row${row.key}`} height={60}>
            <TextInput
              value={row.text}
              onChangeText={(t) => setRow(row.key, { text: t })}
              onFocus={() => setFocused(`row${row.key}`)}
              onBlur={() => setFocused(null)}
              placeholder={i === 0 ? '무엇을 살까요? (예: 건전지 AA)' : '예: 수세미'}
              placeholderTextColor={colors.dim}
              accessibilityLabel={`품목 ${i + 1}`}
              maxLength={60}
              style={inputStyle}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={row.photoUri ? '사진 바꾸기' : '사진 붙이기'}
              onPress={() => attachPhoto(row.key)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                borderWidth: row.photoUri ? 0 : 1,
                borderStyle: 'dashed',
                borderColor: '#4A535E',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}>
              {row.photoUri ? (
                <Image source={{ uri: row.photoUri }} contentFit="cover" style={{ width: 44, height: 44 }} />
              ) : (
                <CameraIcon size={20} color={colors.sub} />
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${row.text || '빈 품목'} 지우기`}
              onPress={() => removeRow(row.key)}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <CloseIcon size={18} color={colors.dim} />
            </Pressable>
          </Field>
        </Animated.View>
      ))}
      <Pressable
        onPress={addRow}
        accessibilityRole="button"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          height: 48,
          paddingHorizontal: 16,
          borderRadius: radius.input,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.line,
        }}>
        <PlusIcon size={18} color={colors.sub} />
        <Text color={colors.sub}>품목 추가</Text>
      </Pressable>
    </View>
  );
}
