import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useReducedMotion } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Circular progress (0..1) with an animated sweep. Children render in the centre; default is the percentage. */
export function ProgressRing({ progress, size = 56, stroke = 6, color, label, children }: { progress: number; size?: number; stroke?: number; color?: string; label?: string; children?: ReactNode }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) {
      t.setValue(p);
      return;
    }
    // strokeDashoffset is not native-driver capable.
    Animated.timing(t, { toValue: p, duration: 700, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: false }).start();
  }, [t, p, reduce]);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Progress'}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surface2} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? colors.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={t.interpolate({ inputRange: [0, 1], outputRange: [c, 0] })}
        />
      </Svg>
      {children ?? (
        <Text size={Math.max(10, size * 0.24)} weight="bold">
          {Math.round(p * 100)}%
        </Text>
      )}
    </View>
  );
}
