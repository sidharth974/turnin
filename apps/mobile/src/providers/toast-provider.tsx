import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { USE_NATIVE_DRIVER } from '@/components/ui/motion';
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
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: USE_NATIVE_DRIVER }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: USE_NATIVE_DRIVER }).start(() => setToast(null));
      }, tone === 'error' ? 4800 : 3200);
    },
    [opacity],
  );

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const value = useMemo<ToastApi>(() => ({ show, success: (m) => show(m, 'success'), error: (m) => show(m, 'error') }), [show]);

  const edge = toast?.tone === 'error' ? colors.danger : toast?.tone === 'success' ? colors.ok : colors.accentInk;
  return (
    <Ctx.Provider value={value}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={{ position: 'absolute', left: 16, right: 16, top: insets.top + 10, opacity, alignItems: 'center', zIndex: 1000 }}>
          <View
            style={{
              maxWidth: 480,
              width: '100%',
              backgroundColor: colors.text,
              borderRadius: radius.field + 4,
              paddingVertical: 12,
              paddingHorizontal: 16,
              borderLeftWidth: 4,
              borderLeftColor: edge,
            }}>
            <Text size={14} lineHeight={20} style={{ color: colors.bg }}>
              {toast.message}
            </Text>
          </View>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
