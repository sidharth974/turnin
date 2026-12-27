import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, createContext, Fragment, isValidElement, useContext, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotificationBell } from '@/components/shell/notification-bell';
import { Avatar } from '@/components/ui/avatar';
import { isHovered, useHover } from '@/components/ui/motion';
import { Divider } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { breakpointFor, type Breakpoint } from '@/lib/layout';
import { useTheme } from '@/theme/theme-provider';
import { CONTENT_MAX, GUTTER, radius, TOUCH } from '@/theme/tokens';

/** `{ narrow < 900 px | wide >= 900 px }` for the current window. Re-renders on resize / rotation. */
export function useBreakpoint(): { width: number; height: number; name: Breakpoint; isWide: boolean; isNarrow: boolean } {
  const { width, height } = useWindowDimensions();
  const name = breakpointFor(width);
  return { width, height, name, isWide: name === 'wide', isNarrow: name === 'narrow' };
}

/** Shell layouts set this so ScreenScaffold knows whether a bottom tab bar already owns the bottom safe area. */
export const ShellContext = createContext<{ tabBar: boolean; sidebar: boolean }>({ tabBar: false, sidebar: false });

export function AppBar({ title, subtitle, right, back, onBack, serif = true }: { title: string; subtitle?: string; right?: ReactNode; /** Show a back chevron (detail screens). */ back?: boolean; onBack?: () => void; serif?: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: back ? 6 : GUTTER, minHeight: 56 }}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
          style={(st) => ({ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: isHovered(st) ? colors.surface2 : 'transparent' })}>
          <ChevronLeft size={24} color={colors.text} strokeWidth={1.9} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1, paddingVertical: 8 }}>
        <Text variant="section" serif={serif} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingRight: back ? 6 : 0 }}>{right}</View> : null}
    </View>
  );
}

export type ScreenScaffoldProps = {
  title?: string;
  subtitle?: string;
  /** Detail screens: shows a back chevron. */
  back?: boolean;
  onBack?: () => void;
  /** Icon buttons for the app bar (use `IconButton`). */
  right?: ReactNode;
  /** Set on the 5 tab-root screens: adds the notifications bell to the app bar on narrow layouts. */
  tabRoot?: boolean;
  children: ReactNode;
  /** Wrap children in a ScrollView (default true). Pass false when the child is a FlatList/own scroller. */
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Sticky bottom action area (e.g. the Submit button). */
  footer?: ReactNode;
  /** Max content width on wide screens: reading 720, default 880, wide 1120, full = unlimited. */
  width?: keyof typeof CONTENT_MAX | 'full';
  /** Gap between direct children (default 16). */
  gap?: number;
  contentStyle?: StyleProp<ViewStyle>;
  /** Hide the app bar entirely (login-style screens). */
  bare?: boolean;
};

/**
 * Root container of every screen: background, safe areas, app bar, centred max-width content on wide screens,
 * pull-to-refresh, keyboard avoidance and an optional sticky footer.
 */
export function ScreenScaffold({ title, subtitle, back, onBack, right, tabRoot, children, scroll = true, refreshing, onRefresh, footer, width = 'default', gap = 16, contentStyle, bare }: ScreenScaffoldProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useBreakpoint();
  const shell = useContext(ShellContext);
  const maxWidth = width === 'full' ? undefined : CONTENT_MAX[width];
  const pad = isWide ? 28 : GUTTER;
  const bottom = shell.tabBar && !footer ? 0 : insets.bottom;
  // Narrow tab screens carry the notifications bell top-right; wide screens have it in the sidebar.
  const bar = tabRoot && shell.tabBar ? <>{right}<NotificationBell /></> : right;
  const inner: StyleProp<ViewStyle> = { width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: pad };

  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[{ paddingTop: 4, paddingBottom: 28 + (footer ? 0 : bottom), gap }, inner, contentStyle]}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.accentInk} colors={[colors.accentInk]} /> : undefined}>
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, inner, contentStyle]}>{children}</View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      {bare || !title ? null : (
        <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: isWide ? 28 - (back ? 6 : 0) : 0 }}>
          <AppBar title={title} subtitle={subtitle} back={back} onBack={onBack} right={bar} />
        </View>
      )}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {body}
      </KeyboardAvoidingView>
      {footer ? (
        <View style={{ backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border, paddingBottom: bottom + 10, paddingTop: 10 }}>
          <View style={[{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: pad }]}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Titled group. With `card` (default) children sit on one flat rounded surface separated by hairlines, ideal for
 * `Row`s. Use `card={false}` for free-form content.
 */
export function Section({ title, action, children, card = true, footer }: { title?: string; action?: { label: string; onPress: () => void }; children: ReactNode; card?: boolean; footer?: string }) {
  const { colors } = useTheme();
  const items = Children.toArray(children);
  return (
    <View style={{ gap: 8 }}>
      {title || action ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, minHeight: 28 }}>
          {title ? (
            <Text size={12} weight="semibold" color="muted" accessibilityRole="header" style={{ letterSpacing: 0.9, textTransform: 'uppercase' }}>
              {title}
            </Text>
          ) : <View />}
          {action ? (
            <Pressable accessibilityRole="button" accessibilityLabel={action.label} hitSlop={10} onPress={action.onPress}>
              <Text size={13} weight="semibold" color="accentInk">
                {action.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {card ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden' }}>
          {items.map((c, i) => (
            <Fragment key={isValidElement(c) && c.key != null ? c.key : i}>
              {i > 0 ? <Divider inset={16} /> : null}
              {c}
            </Fragment>
          ))}
        </View>
      ) : (
        <View style={{ gap: 12 }}>{children}</View>
      )}
      {footer ? (
        <Text variant="caption" color="muted" style={{ paddingHorizontal: 4 }}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export type RowProps = {
  title: string;
  /** Secondary line (muted). */
  secondary?: string;
  /** Lucide icon in a soft circle. */
  icon?: LucideIcon;
  /** Or a person: renders an Avatar. */
  avatar?: { name?: string | null; code?: string | null };
  /** Fully custom leading node (overrides icon/avatar). */
  leading?: ReactNode;
  /** Trailing node (e.g. a StatusPill). Only ONE accent element per row: keep the rest neutral. */
  trailing?: ReactNode;
  /** Trailing muted text (e.g. "18/20"). */
  value?: string;
  onPress?: () => void;
  /** Chevron after the content; default = true when `onPress` is set. */
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
};

/** List row: leading icon/avatar, title, secondary line, trailing value/node/chevron. Min height 56, hover + press states. */
export function Row({ title, secondary, icon: Icon, avatar, leading, trailing, value, onPress, chevron, danger, disabled, selected, accessibilityLabel }: RowProps) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const showChevron = chevron ?? !!onPress;
  const lead = leading ?? (avatar ? <Avatar name={avatar.name} code={avatar.code} size={40} /> : Icon ? (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={19} color={danger ? colors.danger : colors.text2} strokeWidth={1.8} />
    </View>
  ) : null);
  const content = (
    <>
      {lead}
      <View style={{ flex: 1, gap: 2 }}>
        <Text size={15.5} weight="medium" color={danger ? 'danger' : 'text'} numberOfLines={2}>
          {title}
        </Text>
        {secondary ? (
          <Text variant="meta" color="muted" numberOfLines={2}>
            {secondary}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text size={14} color="muted">
          {value}
        </Text>
      ) : null}
      {trailing}
      {showChevron ? <ChevronRight size={18} color={colors.muted} strokeWidth={1.8} /> : null}
    </>
  );
  const s = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: selected ? colors.accentSoft : hovered && onPress ? colors.surface2 : 'transparent', opacity: disabled ? 0.5 : 1 };
  if (!onPress) return <View style={s}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? [title, secondary].filter(Boolean).join(', ')} accessibilityState={{ disabled: !!disabled, selected: !!selected }} disabled={disabled} onPress={onPress} {...handlers} style={({ pressed }) => [s, pressed ? { backgroundColor: colors.surface2 } : null]}>
      {content}
    </Pressable>
  );
}

