import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Motion kit. Principles: anticipation + squash (press in), follow-through (spring on release), ease in/out,
 * staging (stagger). Everything respects the OS "reduce motion" setting (`useReducedMotion`).
 */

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

/** Press feedback: squash on touch down, springy release. Pair with `APressable`. */
export function useSquish(depth = 0.96) {
  const reduce = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const onPressIn = useCallback(() => {
    if (reduce) return;
    Animated.timing(scale, { toValue: depth, duration: 80, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [scale, depth, reduce]);
  const onPressOut = useCallback(() => {
    if (reduce) return;
    Animated.spring(scale, { toValue: 1, friction: 3.5, tension: 260, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [scale, reduce]);
  return { scale, onPressIn, onPressOut };
}

/** Squash-and-stretch whenever `trigger` becomes truthy / changes (e.g. submission accepted). Spread into a transform. */
export function useBump(trigger: unknown) {
  const reduce = useReducedMotion();
  const [x] = useState(() => new Animated.Value(1));
  const [y] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!trigger || reduce) return;
    Animated.sequence([
      Animated.parallel([
        Animated.timing(x, { toValue: 1.05, duration: 90, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(y, { toValue: 0.9, duration: 90, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
      Animated.parallel([
        Animated.spring(x, { toValue: 1, friction: 4, tension: 200, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.spring(y, { toValue: 1, friction: 4, tension: 200, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    ]).start();
  }, [trigger, x, y, reduce]);
  return { scaleX: x, scaleY: y };
}

/** Fades and rises into place; stagger with `index` (max 6 steps of 70 ms) to lead the eye down a list. */
export function FadeRise({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) {
      t.setValue(1);
      return;
    }
    Animated.timing(t, { toValue: 1, duration: 480, delay: Math.min(index, 6) * 70, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [t, index, reduce]);
  return (
    <Animated.View style={[style, { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
