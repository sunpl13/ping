import type React from 'react';
import { useRef, useState } from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';

import { formatClock } from '@/lib/settings';
import { colors } from '@/theme';

import { haptic } from './motion';
import { Text } from './text';

const THUMB = 28;
const HOURS = 24;

/**
 * 알림 시간대: 0시~24시 막대 위의 두 손잡이(1시간 단위). 시작이 끝보다 늦을 수는 없다(자정 넘는 시간대는 시험판에서 고르지 않음).
 */
export function TimeWindowPicker({
  startMin,
  endMin,
  onChange,
}: {
  startMin: number;
  endMin: number;
  onChange: (startMin: number, endMin: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const [trackX, setTrackX] = useState(0);
  const trackRef = useRef<React.ComponentRef<typeof View>>(null);
  const start = Math.round(startMin / 60);
  const end = Math.max(start + 1, Math.round(endMin / 60));
  const xOf = (h: number) => (width * h) / HOURS;

  const setFromX = (which: 'start' | 'end', x: number) => {
    if (!width) return;
    const h = Math.round((Math.min(Math.max(x, 0), width) / width) * HOURS);
    if (which === 'start') {
      const ns = Math.min(h, end - 1);
      if (ns !== start) {
        haptic.select();
        onChange(ns * 60, end * 60);
      }
    } else {
      const ne = Math.max(h, start + 1);
      if (ne !== end) {
        haptic.select();
        onChange(start * 60, ne * 60);
      }
    }
  };

  const pan = (which: 'start' | 'end') =>
    Gesture.Pan()
      .hitSlop({ horizontal: 12, vertical: 16 })
      .onUpdate((e) => {
        runOnJS(setFromX)(which, e.absoluteX - trackX);
      });

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View>
          <Text variant="caption" color={colors.sub}>
            시작
          </Text>
          <Text variant="heading" accessibilityLiveRegion="polite">
            {formatClock(start * 60)}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text variant="caption" color={colors.sub}>
            끝
          </Text>
          <Text variant="heading" accessibilityLiveRegion="polite">
            {end === 24 ? '자정' : formatClock(end * 60)}
          </Text>
        </View>
      </View>
      <View
        ref={trackRef}
        onLayout={(e: LayoutChangeEvent) => {
          setWidth(e.nativeEvent.layout.width);
          trackRef.current?.measureInWindow((x: number) => setTrackX(x));
        }}
        style={{ height: THUMB, justifyContent: 'center', marginHorizontal: THUMB / 2 }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line }} />
        {width > 0 ? (
          <>
            <View
              style={{
                position: 'absolute',
                left: xOf(start),
                width: xOf(end) - xOf(start),
                height: 6,
                borderRadius: 3,
                backgroundColor: colors.lime,
              }}
            />
            {(['start', 'end'] as const).map((which) => (
              <GestureDetector key={which} gesture={pan(which)}>
                <View
                  accessible
                  accessibilityRole="adjustable"
                  accessibilityLabel={which === 'start' ? '시작 시각' : '끝 시각'}
                  accessibilityValue={{ text: formatClock((which === 'start' ? start : end) * 60) }}
                  accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                  onAccessibilityAction={(e) => {
                    const d = e.nativeEvent.actionName === 'increment' ? 1 : -1;
                    if (which === 'start') onChange(Math.min(Math.max(start + d, 0), end - 1) * 60, end * 60);
                    else onChange(start * 60, Math.min(Math.max(end + d, start + 1), 24) * 60);
                  }}
                  style={{
                    position: 'absolute',
                    left: xOf(which === 'start' ? start : end) - THUMB / 2,
                    width: THUMB,
                    height: THUMB,
                    borderRadius: THUMB / 2,
                    backgroundColor: colors.text,
                    borderWidth: 3,
                    borderColor: colors.lime,
                  }}
                />
              </GestureDetector>
            ))}
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 4 }}>
        {[0, 6, 12, 18, 24].map((h) => (
          <Text key={h} variant="caption" color={colors.dim}>
            {h}시
          </Text>
        ))}
      </View>
    </View>
  );
}
