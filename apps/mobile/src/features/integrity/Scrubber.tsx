import { useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';
import { useLatest } from '@/features/codelab/use-latest';
import { useTheme } from '@/theme/theme-provider';
import { radius, TOUCH } from '@/theme/tokens';

export type ScrubMarker = { index: number; kind: 'paste' | 'unexplained' | 'gap' };

/**
 * Accessible slider for the replay timeline: drag or tap the track, or use the screen reader increment/decrement
 * actions. Markers are small ticks (paste attempts, unexplained text, long gaps); they are also listed in text by the
 * caller so meaning is never colour-only.
 */
export function Scrubber({
  value,
  max,
  onChange,
  markers = [],
  label,
  valueText,
}: {
  value: number;
  max: number;
  onChange: (v: number) => void;
  markers?: ScrubMarker[];
  label: string;
  valueText: string;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const ref = useLatest({ w, max, onChange });
  // the responder is created once; it reads the latest props through the ref from gesture callbacks only
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const at = (x: number) => {
      const { w: width, max: m, onChange: cb } = ref.current;
      if (width <= 0 || m <= 0) return;
      cb(Math.round(Math.max(0, Math.min(1, x / width)) * m));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
      onPanResponderMove: (e) => at(e.nativeEvent.locationX),
      onPanResponderTerminationRequest: () => false,
    });
  });
  const frac = max > 0 ? value / max : 0;
  const tone = (k: ScrubMarker['kind']) => (k === 'paste' ? colors.danger : k === 'unexplained' ? colors.warn : colors.muted);
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max, now: value, text: valueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment') onChange(Math.min(max, value + 1));
        if (e.nativeEvent.actionName === 'decrement') onChange(Math.max(0, value - 1));
      }}
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={{ height: TOUCH, justifyContent: 'center' }}
      {...pan.panHandlers}>
      <View pointerEvents="none" style={{ height: 6, borderRadius: radius.pill, backgroundColor: colors.surface2 }}>
        <View style={{ width: `${frac * 100}%`, height: 6, borderRadius: radius.pill, backgroundColor: colors.accentInk }} />
      </View>
      {markers.map((m, i) =>
        max > 0 ? <View key={i} pointerEvents="none" style={{ position: 'absolute', left: `${(m.index / max) * 100}%`, top: 8, width: 3, height: 10, marginLeft: -1, backgroundColor: tone(m.kind), borderRadius: 1 }} /> : null,
      )}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: w > 0 ? Math.max(0, Math.min(w - 20, frac * w - 10)) : 0, top: TOUCH / 2 - 10, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accentInk, borderWidth: 3, borderColor: colors.surface }}
      />
    </View>
  );
}
