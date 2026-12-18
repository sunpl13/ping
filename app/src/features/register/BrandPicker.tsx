import { Pressable, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { SUGGESTED_BRANDS, suggestBrands } from '@/lib/brandSuggest';
import { colors, duration, fonts } from '@/theme';
import { Chip } from '@/ui/Chip';
import { haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

import { Field, inputStyle } from './Field';

const bold = { fontFamily: fonts.bold };

/** "근처 아무 곳" 모드: 브랜드 입력, 안내 문구, 추천 목록, 브랜드 칩, 최근 브랜드 */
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
  const name = brand.trim();
  const suggestions = focused === 'brand' ? suggestBrands(brand, recent) : [];

  const pickBrand = (name: string) => {
    haptic.light();
    setBrand(name);
  };

  return (
    <View style={{ gap: 10 }}>
      <Field focused={focused === 'brand'}>
        <TextInput
          value={brand}
          onChangeText={setBrand}
          onFocus={() => setFocused('brand')}
          onBlur={() => setFocused(null)}
          placeholder="예: 다이소, 철물점"
          placeholderTextColor={colors.dim}
          accessibilityLabelledBy="brandLabel"
          maxLength={40}
          returnKeyType="next"
          style={inputStyle}
        />
      </Field>
      {/* 비었을 때는 "어디서든"을, 입력했을 때는 그 이름을 강조한다 */}
      <Text variant="caption" color={colors.sub}>
        {name ? (
          <>
            근처를 지나가면{' '}
            <Text variant="caption" color={colors.lime} style={bold}>
              {name}
            </Text>{' '}
            어디서든 알려 드려요.
          </>
        ) : (
          <>
            근처를 지나가면 같은 이름의 매장{' '}
            <Text variant="caption" color={colors.lime} style={bold}>
              어디서든
            </Text>{' '}
            알려 드려요.
          </>
        )}
      </Text>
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
