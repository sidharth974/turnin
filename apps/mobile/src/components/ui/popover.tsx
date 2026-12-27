import { Check, ChevronDown, EllipsisVertical, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { EASE, USE_NATIVE_DRIVER, useHover, useReducedMotion } from '@/components/ui/motion';
import { HAIRLINE, IconButton } from '@/components/ui/primitives';
import { useWebKeys } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { previewFlag } from '@/lib/preview-flags';
import { placePopover, type Rect } from '@/lib/popover';
import { useTheme } from '@/theme/theme-provider';
import { radius, SIZE } from '@/theme/tokens';

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };

/**
 * Anchored popover card. Measures `anchor` when it opens, sits below it (flips above when there is no room), closes on
 * outside press, Escape and Android back. Soft shadow is allowed here (and only on popovers). The `Menu` is built on it.
 */
export function Popover({ visible, onClose, anchor, align = 'start', width, minWidth = 200, prefer = 'below', children }: { visible: boolean; onClose: () => void; anchor: Measurable | null; align?: 'start' | 'end'; /** Fixed width, or `'anchor'` to match the trigger. */ width?: number | 'anchor'; minWidth?: number; prefer?: 'below' | 'above'; children: ReactNode }) {
  const { colors, name } = useTheme();
  const win = useWindowDimensions();
  const reduce = useReducedMotion();
  const [rect, setRect] = useState<Rect | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [t] = useState(() => new Animated.Value(0));
  useWebKeys(visible, { escape: onClose });

  useEffect(() => {
    if (!visible) {
      setRect(null); // eslint-disable-line react-hooks/set-state-in-effect
      setSize(null);
      t.setValue(0);
      return;
    }
    anchor?.measureInWindow((x, y, w, h) => setRect({ x, y, width: w, height: h }));
  }, [visible, anchor, t, win.width, win.height]);

  const ready = visible && rect && size;
  useEffect(() => {
    if (!ready) return;
    if (reduce) t.setValue(1);
    else Animated.timing(t, { toValue: 1, duration: 140, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [ready, t, reduce]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize((p) => (p && Math.abs(p.width - w) < 1 && Math.abs(p.height - h) < 1 ? p : { width: w, height: h }));
  }, []);

  if (!visible) return null;
  const w = width === 'anchor' ? Math.max(rect?.width ?? minWidth, 120) : (width ?? undefined);
  const place = rect && size ? placePopover(rect, size, win, { align, prefer }) : null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close menu" accessibilityRole="button" onPress={onClose} style={{ flex: 1 }}>
        <Animated.View
          onLayout={onLayout}
          style={{
            position: 'absolute',
            left: place?.left ?? 0,
            top: place?.top ?? 0,
            width: w,
            minWidth,
            maxWidth: win.width - 16,
            maxHeight: place?.maxHeight,
            opacity: place ? t : 0,
            transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [place?.side === 'above' ? 4 : -4, 0] }) }],
            backgroundColor: colors.surface,
            borderRadius: radius.field,
            borderWidth: HAIRLINE,
            borderColor: colors.border,
            padding: 6,
            overflow: 'hidden',
            ...(Platform.OS === 'web' ? ({ boxShadow: name === 'dark' ? '0 8px 24px rgba(0,0,0,.5)' : '0 8px 24px rgba(10,10,10,.10)' } as object) : { elevation: 6, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }),
          }}>
          <Pressable accessible={false} onPress={() => {}} style={{ flexShrink: 1 }}>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

export type MenuItem = {
  label: string;
  icon?: LucideIcon;
  onPress?: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** Shows a check at the end (option lists). */
  selected?: boolean;
  /** Muted text at the end. */
  hint?: string;
};
export type MenuEntry = MenuItem | { separator: true };
const isSep = (e: MenuEntry): e is { separator: true } => 'separator' in e;

function MenuRow({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const Icon = item.icon;
  const fg = item.disabled ? colors.muted : item.danger ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={item.label}
      accessibilityState={{ disabled: !!item.disabled, selected: !!item.selected }}
      disabled={item.disabled}
      onPress={() => {
        onClose();
        item.onPress?.();
      }}
      {...handlers}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.menuRow, paddingHorizontal: 10, borderRadius: 8, backgroundColor: pressed || hovered ? colors.surface2 : 'transparent', opacity: item.disabled ? 0.55 : 1 })}>
      {Icon ? <Icon size={16} color={item.disabled ? colors.muted : item.danger ? colors.danger : colors.text2} strokeWidth={1.5} /> : null}
      <Text size={14} weight="regular" style={{ flex: 1, color: fg }} numberOfLines={1}>
        {item.label}
      </Text>
      {item.hint ? (
        <Text size={12} color="muted">
          {item.hint}
        </Text>
      ) : null}
      {item.selected ? <Check size={16} color={colors.text} strokeWidth={1.5} /> : null}
    </Pressable>
  );
}

/** Dropdown menu card on a `Popover`: 40 px rows, 16 px thin icon + 14 px label, muted disabled rows, `{ separator: true }` lines. */
export function Menu({ visible, onClose, anchor, items, align = 'start', width, minWidth, prefer }: { visible: boolean; onClose: () => void; anchor: Measurable | null; items: MenuEntry[]; align?: 'start' | 'end'; width?: number | 'anchor'; minWidth?: number; prefer?: 'below' | 'above' }) {
  const { colors } = useTheme();
  return (
    <Popover visible={visible} onClose={onClose} anchor={anchor} align={align} width={width} minWidth={minWidth} prefer={prefer}>
      <View accessibilityRole="menu" style={{ gap: 0 }}>
        {items.map((it, i) => (isSep(it) ? <View key={`s${i}`} style={{ height: HAIRLINE, backgroundColor: colors.divider, marginVertical: 4, marginHorizontal: 4 }} /> : <MenuRow key={`${i}-${it.label}`} item={it} onClose={onClose} />))}
      </View>
    </Popover>
  );
}

/** Wraps any trigger: gives you the anchor ref, open state and the `<Menu>` in one place. */
export function useMenu() {
  const [anchor, setAnchor] = useState<Measurable | null>(null);
  const [open, setOpen] = useState(false);
  return { anchor, setAnchor, open, show: () => setOpen(true), close: () => setOpen(false), toggle: () => setOpen((v) => !v) };
}

let previewMenuUsed = false;

/** Icon-only trigger (default ⋮) that opens a `Menu` anchored under it. Renders nothing when every entry is empty. */
export function MenuButton({ items, label = 'More actions', icon = EllipsisVertical, align = 'end', size = 16, box = 40 }: { items: MenuEntry[]; label?: string; icon?: LucideIcon; align?: 'start' | 'end'; size?: number; box?: number }) {
  const { anchor, setAnchor, open, close, toggle, show } = useMenu();
  useEffect(() => {
    if (!previewFlag('menu', 'open') || previewMenuUsed) return;
    previewMenuUsed = true;
    const id = setTimeout(show, 700);
    return () => clearTimeout(id);
  }, [show]);
  if (items.length === 0) return null;
  return (
    <>
      <View ref={setAnchor} collapsable={false}>
        <IconButton icon={icon} label={label} size={size} box={box} active={open} onPress={toggle} />
      </View>
      <Menu visible={open} onClose={close} anchor={anchor} items={items} align={align} />
    </>
  );
}

export type SelectOption<T extends string = string> = { value: T; label: string; icon?: LucideIcon };

/** Bordered field with a chevron that opens a `Menu` of options (like the "Thinking level" select). */
export function SelectField<T extends string>({ value, options, onChange, placeholder = 'Select', label, disabled }: { value: T | null | undefined; options: SelectOption<T>[]; onChange: (v: T) => void; placeholder?: string; label?: string; disabled?: boolean }) {
  const { colors } = useTheme();
  const { anchor, setAnchor, open, close, toggle } = useMenu();
  const cur = options.find((o) => o.value === value);
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text size={13} weight="medium" color="text2">
          {label}
        </Text>
      ) : null}
      <View ref={setAnchor} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label ? `${label}: ${cur?.label ?? placeholder}` : (cur?.label ?? placeholder)}
          accessibilityState={{ expanded: open, disabled: !!disabled }}
          disabled={disabled}
          onPress={toggle}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: SIZE.field, paddingHorizontal: 12, borderRadius: radius.field, borderWidth: HAIRLINE, borderColor: open ? colors.text : colors.border, backgroundColor: colors.surface, opacity: disabled ? 0.5 : 1 }}>
          {cur?.icon ? <cur.icon size={16} color={colors.text2} strokeWidth={1.5} /> : null}
          <Text size={14} style={{ flex: 1, color: cur ? colors.text : colors.muted }} numberOfLines={1}>
            {cur?.label ?? placeholder}
          </Text>
          <ChevronDown size={16} color={colors.muted} strokeWidth={1.5} />
        </Pressable>
      </View>
      <Menu visible={open} onClose={close} anchor={anchor} width="anchor" items={options.map((o) => ({ label: o.label, icon: o.icon, selected: o.value === value, onPress: () => onChange(o.value) }))} />
    </View>
  );
}
