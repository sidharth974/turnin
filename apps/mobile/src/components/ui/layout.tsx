import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Menu as MenuIcon, SlidersHorizontal, type LucideIcon } from 'lucide-react-native';
import { Children, createContext, Fragment, isValidElement, useContext, useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Drawer } from '@/components/ui/drawer';
import { MenuButton, type MenuEntry } from '@/components/ui/popover';
import { previewFlag } from '@/lib/preview-flags';
import { useUnreadCount } from '@/lib/api/badge';
import { useHover } from '@/components/ui/motion';
import { BleedContext, Divider, HAIRLINE, IconButton, PadContext } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { breakpointFor, type Breakpoint } from '@/lib/layout';
import { useTheme } from '@/theme/theme-provider';
import { CourseDot } from '@/components/ui/course';
import { CONTENT_MAX, GUTTER, GUTTER_WIDE, SECTION_GAP } from '@/theme/tokens';

/** `{ narrow < 900 px | wide >= 900 px }` for the current window. Re-renders on resize / rotation. */
export function useBreakpoint(): { width: number; height: number; name: Breakpoint; isWide: boolean; isNarrow: boolean } {
  const { width, height } = useWindowDimensions();
  const name = breakpointFor(width);
  return { width, height, name, isWide: name === 'wide', isNarrow: name === 'narrow' };
}

/** The AppShell sets this: `sidebar` = persistent sidebar (wide); `openNav` opens the left drawer (narrow only). */
export const ShellContext = createContext<{ tabBar: boolean; sidebar: boolean; openNav?: () => void }>({ tabBar: false, sidebar: false });

/** Hamburger that opens the left nav drawer; carries a dot when notifications are unread. */
function NavButton() {
  const shell = useContext(ShellContext);
  const unread = useUnreadCount().data ?? 0;
  if (!shell.openNav) return null;
  return <IconButton icon={MenuIcon} size={18} label={unread > 0 ? `Open menu, ${unread} unread notifications` : 'Open menu'} badge={unread > 0} onPress={shell.openNav} />;
}

function BackButton({ onBack }: { onBack?: () => void }) {
  const router = useRouter();
  return <IconButton icon={ChevronLeft} size={18} label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />;
}

export type ScreenPanel = {
  title: string;
  /** Trigger icon (default sliders). */
  icon?: LucideIcon;
  /** Accessible label of the trigger (default `Open <title>`). */
  label?: string;
  children: ReactNode;
  /** Small icon actions in the panel header, before the X. */
  actions?: ReactNode;
  /** Wide screens: start docked open. */
  defaultOpen?: boolean;
  /** Show a dot on the trigger (e.g. filters active). */
  badge?: boolean;
  /** Controlled open state (optional): lets the screen open the panel from elsewhere (a row, a button). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/**
 * Screen top bar. Narrow (AI Studio style): 52 px, hamburger (or back) on the left, 17/400 title, then the contextual
 * actions: `right`, the ⋮ `menu` and the panel trigger. Wide: a big light title (28/300) with the same actions on the right.
 */
export function ScreenHeader({ title, subtitle, right, back, onBack, menu, panelTrigger }: { title: string; subtitle?: string; right?: ReactNode; /** Show a back chevron (detail screens). */ back?: boolean; onBack?: () => void; menu?: MenuEntry[]; panelTrigger?: ReactNode; /** @deprecated no-op */ serif?: boolean }) {
  const { colors } = useTheme();
  const { isWide } = useBreakpoint();
  const pad = useContext(PadContext);
  const actions = (
    <>
      {right}
      {menu && menu.length > 0 ? <MenuButton items={menu} /> : null}
      {panelTrigger}
    </>
  );
  if (!isWide) {
    return (
      <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: pad - 12, paddingRight: pad - 12 }}>
        {back ? <BackButton onBack={onBack} /> : <NavButton />}
        <Text size={17} lineHeight={24} weight="regular" style={{ flex: 1, marginLeft: 6, color: colors.text }} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>{actions}</View>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: back ? pad - 10 : pad, paddingRight: pad - 8, paddingTop: 28, paddingBottom: 16, minHeight: 56 }}>
      {back ? <BackButton onBack={onBack} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text variant="screenTitle" numberOfLines={back ? 2 : 1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="meta" color="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0 }}>{actions}</View>
    </View>
  );
}

/** Old name of `ScreenHeader` (same props). */
export const AppBar = ScreenHeader;

export type ScreenScaffoldProps = {
  title?: string;
  subtitle?: string;
  /** Detail screens: shows a back chevron instead of the hamburger. */
  back?: boolean;
  onBack?: () => void;
  /** Contextual header action(s): an `IconButton` or a compact `Button`. Secondary actions belong in `menu`. */
  right?: ReactNode;
  /** Items of the ⋮ menu in the header (secondary / rare actions). Empty or missing = no ⋮ button. */
  menu?: MenuEntry[];
  /** Right side panel (filters, settings): adds the sliders trigger to the header; a drawer on narrow, docked on wide. */
  panel?: ScreenPanel;
  /** @deprecated no-op: every screen with a title gets the hamburger now. */
  tabRoot?: boolean;
  children: ReactNode;
  /** Wrap children in a ScrollView (default true). Pass false when the child is a FlatList/own scroller. */
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Sticky bottom action area (e.g. the Submit button). */
  footer?: ReactNode;
  /**
   * Content width on wide screens: `wide` (default) fills the space up to 1100 px, `narrow` ~640 px for forms and
   * reading, `full` is unlimited (editors, two-pane work areas). Old `default`/`reading` still work.
   */
  width?: 'wide' | 'narrow' | 'full' | keyof typeof CONTENT_MAX;
  /** Gap between direct children (default 24 = section gap). */
  gap?: number;
  contentStyle?: StyleProp<ViewStyle>;
  /** Hide the header entirely (login-style screens). */
  bare?: boolean;
};

/**
 * Root container of every screen: page background, safe areas, top bar, content that fills the width beside the sidebar
 * (up to 1100 px), pull-to-refresh, keyboard avoidance and an optional sticky footer. Provides `PadContext` so Rows,
 * `Section`, `Card bleed` and `CourseBanner` can run edge to edge. `menu` adds the ⋮ menu, `panel` the right drawer.
 */
export function ScreenScaffold({ title, subtitle, back, onBack, right, menu, panel, children, scroll = true, refreshing, onRefresh, footer, width = 'wide', gap = SECTION_GAP, contentStyle, bare }: ScreenScaffoldProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useBreakpoint();
  const maxWidth = width === 'full' ? undefined : CONTENT_MAX[width];
  const pad = isWide ? GUTTER_WIDE : GUTTER;
  const bottom = insets.bottom;
  const frame: StyleProp<ViewStyle> = { width: '100%', maxWidth, alignSelf: 'center' };
  const [ownOpen, setOwnOpen] = useState(false);
  const panelOpen = panel?.open ?? ownOpen;
  const setPanelOpen = (v: boolean | ((p: boolean) => boolean)) => {
    const next = typeof v === 'function' ? v(panelOpen) : v;
    setOwnOpen(next);
    panel?.onOpenChange?.(next);
  };
  useEffect(() => {
    if (panel && (previewFlag('panel', 'open') || (panel.defaultOpen && isWide))) setPanelOpen(true); // eslint-disable-line react-hooks/set-state-in-effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!panel, isWide]);
  const PanelIcon = panel?.icon ?? SlidersHorizontal;
  const trigger = panel ? <IconButton icon={PanelIcon} label={panel.label ?? (panelOpen && isWide ? `Hide ${panel.title}` : `Open ${panel.title}`)} active={panelOpen && isWide} badge={panel.badge} onPress={() => setPanelOpen((v) => !v)} /> : null;
  const hasMenu = !!menu && menu.length > 0;

  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[{ paddingTop: 8, paddingBottom: 48 + (footer ? 0 : bottom), gap, paddingHorizontal: pad }, frame, contentStyle]}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.muted} colors={[colors.text]} /> : undefined}>
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, paddingHorizontal: pad }, frame, contentStyle]}>{children}</View>
  );

  const showHeader = !bare && !!title;
  // Wide screens whose content draws its own big heading (title omitted): keep the actions in a slim row.
  const slimActions = !bare && !title && isWide && (hasMenu || !!panel);

  return (
    <PadContext.Provider value={pad}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <View style={{ flex: 1, minWidth: 0, paddingTop: insets.top }}>
          {showHeader ? (
            <View style={frame}>
              <ScreenHeader title={title} subtitle={subtitle} back={back} onBack={onBack} right={right} menu={menu} panelTrigger={trigger} />
              {!isWide && subtitle ? (
                <Text variant="meta" color="muted" style={{ paddingHorizontal: pad, paddingBottom: 4 }}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          ) : slimActions ? (
            <View style={[frame, { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: pad - 8, paddingTop: 12 }]}>
              {hasMenu ? <MenuButton items={menu!} /> : null}
              {trigger}
            </View>
          ) : null}
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {body}
          </KeyboardAvoidingView>
          {footer ? (
            <View style={{ backgroundColor: colors.bg, borderTopWidth: HAIRLINE, borderTopColor: colors.divider, paddingBottom: bottom + 12, paddingTop: 12 }}>
              <View style={[frame, { paddingHorizontal: pad }]}>{footer}</View>
            </View>
          ) : null}
        </View>
        {panel ? (
          <Drawer side="right" visible={panelOpen} onClose={() => setPanelOpen(false)} title={panel.title} actions={panel.actions} dock={isWide} width={isWide ? 320 : undefined}>
            {panel.children}
          </Drawer>
        ) : null}
      </View>
    </PadContext.Provider>
  );
}

/** Section heading: 18/500 title with an optional quiet text action on the right ("See all"). */
export function SectionHeader({ title, action, count }: { title: string; action?: { label: string; onPress: () => void }; count?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexShrink: 1 }}>
        <Text variant="section" accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {count != null ? (
          <Text size={13} weight="medium" color="muted">
            {count}
          </Text>
        ) : null}
      </View>
      {action ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action.label} hitSlop={10} onPress={action.onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text size={13} weight="medium" color="text2">
            {action.label}
          </Text>
          <ChevronRight size={14} color={colors.text2} strokeWidth={1.5} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Full-bleed list group: children (usually `Row`s) separated by inset hairlines, no fill, no radius, no border.
 * Runs edge to edge inside the padded screen body.
 */
export function ListGroup({ children, bleed = true }: { children: ReactNode; /** Cancel the screen padding so rows run edge to edge (default). */ bleed?: boolean }) {
  const pad = useContext(PadContext);
  const items = Children.toArray(children).filter(Boolean);
  return (
    <BleedContext.Provider value={bleed}>
      <View style={bleed ? { marginHorizontal: -pad } : null}>
        {items.map((c, i) => (
          <Fragment key={isValidElement(c) && c.key != null ? c.key : i}>
            {i > 0 ? <Divider inset={pad} /> : null}
            {/* plain text is not a row: give them the page padding back so they align with the heading */}
            {bleed && isValidElement(c) && c.type === Text ? <View style={{ paddingHorizontal: pad }}>{c}</View> : c}
          </Fragment>
        ))}
      </View>
    </BleedContext.Provider>
  );
}

/**
 * Titled block (heading + content). With `card` (default) children are a `ListGroup` of rows; pass `card={false}` for
 * free-form content (gap 12). Despite the old prop name there is no card surface any more.
 */
export function Section({ title, action, children, card = true, footer, count }: { title?: string; action?: { label: string; onPress: () => void }; children: ReactNode; /** true = children are Rows in a ListGroup; false = free-form content. */ card?: boolean; footer?: string; count?: number }) {
  return (
    <View style={{ gap: 12 }}>
      {title || action ? <SectionHeader title={title ?? ''} action={action} count={count} /> : null}
      {card ? <ListGroup>{children}</ListGroup> : <View style={{ gap: 12 }}>{children}</View>}
      {footer ? (
        <Text variant="caption" color="muted">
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
  /** Lucide icon as the leading mark. */
  icon?: LucideIcon;
  /** Or a person: renders an Avatar. */
  avatar?: { name?: string | null; code?: string | null };
  /** Course colour (id, colour id, hex, index): renders a small course dot as the leading mark when there is no icon/avatar. */
  color?: string | number | null;
  /** Fully custom leading node (overrides icon/avatar/color). */
  leading?: ReactNode;
  /** Trailing node (e.g. a StatusPill). Only ONE accent element per row: keep the rest neutral. */
  trailing?: ReactNode;
  /** Trailing muted text (e.g. "18/20"). */
  value?: string;
  onPress?: () => void;
  /** Chevron after the content; default = true when `onPress` is set and nothing else trails. */
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
};

/**
 * List row: leading mark, title, one secondary line, one trailing item. Full-bleed hover/press state, min height
 * 52 (60 with a secondary line). Put rows in a `ListGroup` / `Section` for inset dividers.
 */
export function Row({ title, secondary, icon: Icon, avatar, color, leading, trailing, value, onPress, chevron, danger, disabled, selected, accessibilityLabel }: RowProps) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const pad = useContext(PadContext);
  const showChevron = chevron ?? (!!onPress && !trailing);
  const lead =
    leading ??
    (avatar ? (
      <Avatar name={avatar.name} code={avatar.code} size={36} />
    ) : Icon ? (
      <View style={{ width: 24, alignItems: 'center' }}>
        <Icon size={16} color={danger ? colors.danger : colors.muted} strokeWidth={1.5} />
      </View>
    ) : color != null ? (
      <View style={{ width: 24, alignItems: 'center' }}>
        <CourseDot color={color} size={10} />
      </View>
    ) : null);
  const content = (
    <>
      {lead}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text size={14} lineHeight={22} weight="medium" color={danger ? 'danger' : 'text'} numberOfLines={2}>
          {title}
        </Text>
        {secondary ? (
          <Text variant="meta" color="muted" numberOfLines={2}>
            {secondary}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text size={13} weight="regular" color="muted" style={{ flexShrink: 0 }}>
          {value}
        </Text>
      ) : null}
      {trailing ? <View style={{ flexShrink: 0 }}>{trailing}</View> : null}
      {showChevron ? <ChevronRight size={16} color={colors.muted} strokeWidth={1.5} /> : null}
    </>
  );
  const s = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, minHeight: secondary ? 60 : 52, paddingVertical: 10, paddingHorizontal: pad, backgroundColor: selected ? colors.surface2 : hovered && onPress ? colors.accentSoft : 'transparent', opacity: disabled ? 0.5 : 1 };
  if (!onPress) return <View style={s}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? [title, secondary].filter(Boolean).join(', ')} accessibilityState={{ disabled: !!disabled, selected: !!selected }} disabled={disabled} onPress={onPress} {...handlers} style={({ pressed }) => [s, pressed ? { backgroundColor: colors.surface2 } : null]}>
      {content}
    </Pressable>
  );
}
