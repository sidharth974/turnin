import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, CircleAlert, Info } from 'lucide-react-native';
import { AccessibilityInfo, Animated, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EASE, USE_NATIVE_DRIVER } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export type ToastTone = 'info' | 'success' | 'error';
type Toast = { id: number; message: string; tone: ToastTone };
type ToastApi = {
  show: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  error: (message: string) => void;
};
const noop = () => {};
const Ctx = createContext<ToastApi>({ show: noop, success: noop, error: noop });

/** One toast at a time, top of the screen, announced to screen readers. Use `useToast()`. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: Date.now(), message, tone });
      if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(message);
      Animated.timing(opacity, { toValue: 1, duration: 200, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 240, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start(() => setToast(null));
      }, tone === 'error' ? 4800 : 3200);
    },
    [opacity],
  );

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const value = useMemo<ToastApi>(() => ({ show, success: (m) => show(m, 'success'), error: (m) => show(m, 'error') }), [show]);

  const Icon = toast?.tone === 'error' ? CircleAlert : toast?.tone === 'success' ? Check : Info;
  const iconColor = colors.bg;
  return (
    <Ctx.Provider value={value}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={{ position: 'absolute', left: 16, right: 16, top: insets.top + 12, opacity, transform: [{ translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }], alignItems: 'center', zIndex: 1000 }}>
          <View
            style={{
              maxWidth: 480,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: colors.text,
              borderRadius: radius.pill,
              paddingVertical: 11,
              paddingHorizontal: 18,
            }}>
            <Icon size={16} color={iconColor} strokeWidth={1.5} />
            <Text size={14} lineHeight={20} weight="medium" style={{ color: colors.bg, flexShrink: 1 }}>
              {toast.message}
            </Text>
          </View>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
