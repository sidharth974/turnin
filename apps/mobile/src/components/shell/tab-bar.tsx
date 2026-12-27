import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NAV, type NavRole } from '@/components/shell/nav';
import { EASE, USE_NATIVE_DRIVER, useReducedMotion } from '@/components/ui/motion';
import { HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useBreakpoint } from '@/components/ui/layout';
import { useTourTarget } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

function TabItem({ id, focused, label, Icon, onPress }: { id: string; focused: boolean; label: string; Icon: (typeof NAV)['student'][number]['icon']; onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [t] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    if (reduce) t.setValue(focused ? 1 : 0);
    else Animated.timing(t, { toValue: focused ? 1 : 0, duration: 200, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [focused, t, reduce]);
  const ref = useTourTarget(id);
  return (
    <Pressable ref={ref} collapsable={false} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }} onPress={onPress} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 }}>
      <Animated.View style={{ position: 'absolute', top: 2, bottom: 2, left: 6, right: 6, borderRadius: radius.pill, backgroundColor: colors.surface2, opacity: t }} />
      <View style={{ alignItems: 'center', gap: 3 }}>
        <Icon size={16} strokeWidth={1.5} color={focused ? colors.text : colors.muted} />
        <Text size={11} weight="medium" style={{ color: focused ? colors.text : colors.muted }} lineHeight={14}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Bottom tab bar for narrow screens (hidden on wide, where the sidebar takes over). */
export function makeTabBar(role: NavRole) {
  const items = NAV[role];
  return function AppTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const { isWide } = useBreakpoint();
    if (isWide) return null;
    const currentName = state.routes[state.index]?.name;
    return (
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', backgroundColor: colors.bg, borderTopWidth: HAIRLINE, borderTopColor: colors.divider, paddingTop: 6, paddingHorizontal: 8, paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 6 : 8) }}>
        {items.map((it) => {
          const route = state.routes.find((r) => r.name === it.key);
          if (!route) return null;
          const focused = currentName === it.key;
          return (
            <TabItem
              key={route.key}
              id={`nav-${it.key}`}
              focused={focused}
              label={it.label}
              Icon={it.icon}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) navigateToTab(route.key);
              }}
            />
          );
        })}
      </View>
    );
  };
}
