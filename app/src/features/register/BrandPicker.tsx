import { Pressable, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { SUGGESTED_BRANDS, suggestBrands } from '@/lib/brandSuggest';
import { colors, duration } from '@/theme';
import { Chip } from '@/ui/Chip';
import { haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

import { Field, inputStyle } from './Field';

/** "어디서 살까요?" 섹션: 브랜드 입력, 추천 목록, 브랜드 칩, 최근 브랜드 */
export function BrandPicker({
  brand,
  setBrand,
  recent,
  focused,
  setFocused,
}: {
  brand: string;
  setBrand: (name: string) => void;
  recent: string[];
  focused: string | null;
  setFocused: (f: string | null) => void;
}) {
  const suggestions = focused === 'brand' ? suggestBrands(brand, recent) : [];

  const pickBrand = (name: string) => {
    haptic.light();
    setBrand(name);
  };

  return (
    <View style={{ gap: 10 }}>
      <Text variant="bodyBold" style={{ fontSize: 14 }} nativeID="brandLabel">
        어디서 살까요?
      </Text>
      <Field focused={focused === 'brand'}>
        <TextInput
          value={brand}
          onChangeText={setBrand}
          onFocus={() => setFocused('brand')}
          onBlur={() => setFocused(null)}
          placeholder="예: 다이소"
          placeholderTextColor={colors.dim}
          accessibilityLabelledBy="brandLabel"
          maxLength={40}
          returnKeyType="next"
          style={inputStyle}
        />
      </Field>
      {suggestions.length ? (
        <Animated.View entering={FadeIn.duration(duration.press)} style={{ gap: 2 }}>
          {suggestions.map((s) => (
            <Pressable
              key={s}
              onPress={() => pickBrand(s)}
              accessibilityRole="button"
              accessibilityLabel={`${s} 고르기`}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text color={colors.sub}>{s}</Text>
            </Pressable>
          ))}
        </Animated.View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {SUGGESTED_BRANDS.map((name) => (
          <Chip key={name} label={name} selected={brand.trim() === name} onPress={() => pickBrand(name)} />
        ))}
      </View>
      {recent.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text variant="caption" color={colors.sub}>
            최근
          </Text>
          {recent.slice(0, 15).map((r, i) => (
            <Pressable
              key={r}
              onPress={() => pickBrand(r)}
              hitSlop={14}
              accessibilityRole="button"
              accessibilityLabel={`최근 ${r}`}>
              <Text variant="caption" color={colors.sub}>
                {i > 0 ? '· ' : ''}
                {r}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
