import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NAV, type NavRole } from '@/components/shell/nav';
import { USE_NATIVE_DRIVER, useReducedMotion } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useBreakpoint } from '@/components/ui/layout';
import { useTourTarget } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';

function TabItem({ id, focused, label, Icon, onPress }: { id: string; focused: boolean; label: string; Icon: (typeof NAV)['student'][number]['icon']; onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [t] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    if (reduce) t.setValue(focused ? 1 : 0);
    else Animated.spring(t, { toValue: focused ? 1 : 0, useNativeDriver: USE_NATIVE_DRIVER, friction: 7, tension: 140 }).start();
  }, [focused, t, reduce]);
  const ref = useTourTarget(id);
  return (
    <Pressable ref={ref} collapsable={false} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }} onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 3, paddingTop: 4, minHeight: 48 }}>
      <Animated.View style={{ width: 52, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft, opacity: t, position: 'absolute', top: 4 }} />
      <View style={{ height: 28, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={21} strokeWidth={focused ? 2.2 : 1.7} color={focused ? colors.accentInk : colors.muted} />
      </View>
      <Text size={11} weight={focused ? 'semibold' : 'medium'} style={{ color: focused ? colors.text : colors.muted }} lineHeight={14}>
        {label}
      </Text>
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
        style={{ flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border, paddingTop: 6, paddingHorizontal: 4, paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 6 : 8) }}>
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
