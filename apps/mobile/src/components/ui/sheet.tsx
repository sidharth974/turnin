import { Check, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APressable, USE_NATIVE_DRIVER, useHover, useReducedMotion } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Web: call `onKey` for Escape (and Enter when `enter` is set) while `active`. */
export function useWebKeys(active: boolean, onKey: { escape?: () => void; enter?: () => void }) {
  const { escape, enter } = onKey;
  useEffect(() => {
    if (Platform.OS !== 'web' || !active || typeof document === 'undefined') return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escape) {
        e.preventDefault();
        escape();
      } else if (e.key === 'Enter' && enter && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        enter();
      }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [active, escape, enter]);
}

/**
 * Bottom sheet for secondary options (filters, pickers, confirmations, avatar picker). Dims with the scrim, springs up,
 * closes on scrim tap / Escape / Android back. On wide web screens it is a centred 560 px panel.
 * Content: `SheetAction` rows or any custom children.
 */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      if (reduce) t.setValue(1);
      else Animated.spring(t, { toValue: 1, friction: 9, tension: 90, useNativeDriver: USE_NATIVE_DRIVER }).start();
    } else if (mounted) {
      if (reduce) {
        t.setValue(0);
        setMounted(false);
      } else {
        Animated.timing(t, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }).start(({ finished }) => {
          if (finished) setMounted(false);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  useWebKeys(visible, { escape: onClose });
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={{ flex: 1, opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end', alignItems: 'center' }}>
          <APressable
            accessible={false}
            onPress={() => {}}
            accessibilityViewIsModal
            style={{
              width: '100%',
              maxWidth: 560,
              transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [360, 0] }) }],
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.sheet,
              borderTopRightRadius: radius.sheet,
              paddingBottom: insets.bottom + 12,
              maxHeight: '85%',
            }}>
            <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: 8 }} />
            {title ? (
              <Text variant="sheetTitle" accessibilityRole="header" style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 6 }}>
                {title}
              </Text>
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 10, paddingBottom: 6 }}>
              {children}
            </ScrollView>
          </APressable>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

/** A tappable row inside a Sheet (icon, label, optional subtitle, check when selected). */
export function SheetAction({ label, icon: Icon, onPress, danger, selected, subtitle }: { label: string; icon?: LucideIcon; onPress: () => void; danger?: boolean; selected?: boolean; subtitle?: string }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const fg = danger ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      {...handlers}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.field, backgroundColor: pressed || hovered || selected ? colors.surface2 : 'transparent' })}>
      {Icon ? <Icon size={20} color={fg} strokeWidth={1.8} /> : null}
      <View style={{ flex: 1 }}>
        <Text size={15} weight={selected ? 'semibold' : 'regular'} style={{ color: fg }}>
          {label}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {selected ? <Check size={18} color={colors.accentInk} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}
