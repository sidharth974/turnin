import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { motion } from '@/theme/tokens';

/**
 * Motion kit (design v3, ElevenLabs-calm): fade + rise 10 px over 450 ms with cubic-bezier(.22,1,.36,1), 60 ms stagger,
 * 150 ms press scale .98. No springs or bounce. Everything respects the OS "reduce motion" setting (`useReducedMotion`).
 */
export const EASE = Easing.bezier(motion.ease[0], motion.ease[1], motion.ease[2], motion.ease[3]);

/** react-native-web has no native animation driver: asking for it only prints warnings. */
export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

let reduced = false;
const listeners = new Set<(v: boolean) => void>();
let started = false;
function startReducedMotionWatch() {
  if (started) return;
  started = true;
  const set = (v: boolean) => {
    reduced = v;
    listeners.forEach((l) => l(v));
  };
  AccessibilityInfo.isReduceMotionEnabled().then(set).catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', set);
}

/** True when the user asked the OS to reduce motion. Updates live. */
export function useReducedMotion(): boolean {
  const [v, setV] = useState(reduced);
  useEffect(() => {
    startReducedMotionWatch();
    listeners.add(setV);
    return () => {
      listeners.delete(setV);
    };
  }, []);
  return v;
}

export const APressable = Animated.createAnimatedComponent(Pressable);

/** `hovered` flag of a Pressable style-callback state (web only; RN's types omit it). */
export const isHovered = (s: unknown): boolean => !!(s as { hovered?: boolean }).hovered;

/** Web hover tracking (no-op on native). Spread `handlers` on a Pressable/View. */
export function useHover() {
  const [hovered, setHovered] = useState(false);
  const handlers = Platform.OS === 'web' ? { onHoverIn: () => setHovered(true), onHoverOut: () => setHovered(false) } : {};
  return { hovered, handlers };
}

/** Press feedback: 150 ms scale to .98 and back (no spring). Pair with `APressable`. `depth` is clamped to the subtle range. */
export function useSquish(depth = motion.pressScale) {
  const reduce = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const to = Math.max(depth, 0.97);
  const onPressIn = useCallback(() => {
    if (reduce) return;
    Animated.timing(scale, { toValue: to, duration: motion.press, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [scale, to, reduce]);
  const onPressOut = useCallback(() => {
    if (reduce) return;
    Animated.timing(scale, { toValue: 1, duration: motion.press, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [scale, reduce]);
  return { scale, onPressIn, onPressOut };
}

/** A very small scale pulse whenever `trigger` becomes truthy / changes (e.g. submission accepted). Spread into a transform. */
export function useBump(trigger: unknown) {
  const reduce = useReducedMotion();
  const [x] = useState(() => new Animated.Value(1));
  const [y] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!trigger || reduce) return;
    Animated.sequence([
      Animated.parallel([
        Animated.timing(x, { toValue: 1.02, duration: 160, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(y, { toValue: 1.02, duration: 160, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
      Animated.parallel([
        Animated.timing(x, { toValue: 1, duration: 260, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(y, { toValue: 1, duration: 260, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    ]).start();
  }, [trigger, x, y, reduce]);
  return { scaleX: x, scaleY: y };
}

/** Fades and rises 10 px into place over 450 ms; stagger with `index` (60 ms steps, max 8) to lead the eye down a page. */
export function FadeRise({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) {
      t.setValue(1);
      return;
    }
    Animated.timing(t, { toValue: 1, duration: motion.enter, delay: Math.min(index, motion.maxStagger) * motion.stagger, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [t, index, reduce]);
  return (
    <Animated.View style={[style, { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [motion.rise, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
