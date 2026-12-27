import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { APressable, EASE, USE_NATIVE_DRIVER, useHover, useReducedMotion, useSquish } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { GUTTER, radius, SIZE, withAlpha } from '@/theme/tokens';

/** Horizontal padding of the current screen body; lets full-bleed rows/banners cancel it. Set by ScreenScaffold. */
/** 1 px hairline on web, 2 hairlines on native (crisp but visible). */
/** The thinnest line the screen can draw: 0.5 css px on web, the device hairline on native. */
export const HAIRLINE = Platform.OS === 'web' ? 0.5 : StyleSheet.hairlineWidth;

export const PadContext = createContext<number>(GUTTER);

/**
 * True inside a bleeding `ListGroup` (its children are pulled out to the screen edges by -pad). Non-row content there
 * (empty states, notes, skeletons) uses `useBleedInset()` to put the screen padding back, so text never leaves the page margin.
 */
export const BleedContext = createContext<boolean>(false);
export function useBleedInset(): number {
  const pad = useContext(PadContext);
  return useContext(BleedContext) ? pad : 0;
}

/** Light haptic tick; silently ignored on web / unsupported devices. */
export const tick = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

/**
 * Flat container. By default it has NO fill, border or padding: it is just a grouping `View` (design v2, no cards on
 * cards). `variant="feature"` is the single filled surface allowed per screen (surface2 fill, 16 radius, 16 padding).
 * `bleed` runs the content edge to edge inside a padded screen body. Pass `onPress` to make it a pressable region.
 */
export function Card({
  style,
  children,
  bleed,
  variant = 'flat',
  ...rest
}: { style?: StyleProp<ViewStyle>; children: ReactNode; bleed?: boolean; variant?: 'flat' | 'feature' } & Omit<PressableProps, 'style' | 'children'>) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const pad = useContext(PadContext);
  const feature = variant === 'feature';
  const pressable = !!rest.onPress;
  const s = [
    feature ? styles.feature : null,
    feature ? { backgroundColor: hovered && pressable ? withAlpha(colors.text, 0.06) : colors.surface2, borderWidth: HAIRLINE, borderColor: colors.border } : pressable ? { paddingVertical: 8, borderRadius: radius.field, backgroundColor: hovered ? colors.surface2 : 'transparent' } : null,
    bleed ? { marginHorizontal: -pad, paddingHorizontal: pad, borderRadius: 0 } : null,
    style,
  ];
  if (pressable) {
    return (
      <Pressable accessibilityRole="button" {...handlers} {...rest} style={s}>
        {children}
      </Pressable>
    );
  }
  return <View style={s}>{children}</View>;
}

export function Chip({
  label,
  selected,
  onPress,
  disabled,
  icon: Icon,
  trailing,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  icon?: LucideIcon;
  trailing?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const sq = useSquish();
  const { hovered, handlers } = useHover();
  const fg = selected ? colors.onAccent : colors.text2;
  const content = (
    <>
      {Icon ? <Icon size={14} color={fg} strokeWidth={1.5} /> : null}
      <Text size={13} weight="medium" style={{ color: fg }}>
        {label}
      </Text>
      {trailing}
    </>
  );
  const s = [
    styles.chip,
    { backgroundColor: selected ? colors.accent : hovered ? colors.accentSoft : colors.surface2, borderColor: selected ? colors.accent : colors.border, opacity: disabled ? 0.5 : 1 },
    style,
  ];
  if (!onPress) return <View style={s}>{content}</View>;
  return (
    <APressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      hitSlop={{ top: 5, bottom: 5 }}
      disabled={disabled}
      onPress={() => {
        tick();
        onPress();
      }}
      onPressIn={sq.onPressIn}
      onPressOut={sq.onPressOut}
      {...handlers}
      style={[s, { transform: [{ scale: sq.scale }] }]}>
      {content}
    </APressable>
  );
}

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  /** 32 px high (default 40). */
  compact?: boolean;
  /** Stretch to the container width. */
  full?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', loading, disabled, icon: Icon, compact, full, accessibilityLabel, style }: ButtonProps) {
  const { colors } = useTheme();
  const sq = useSquish();
  const { hovered, handlers } = useHover();
  const dim = disabled || loading;
  const bg = variant === 'primary' ? colors.accent : variant === 'danger' ? colors.danger : variant === 'secondary' ? colors.surface2 : 'transparent';
  const fg = variant === 'primary' ? colors.onAccent : variant === 'danger' ? colors.onDanger : variant === 'secondary' ? colors.text : colors.text;
  const hoverBg = variant === 'ghost' ? colors.accentSoft : variant === 'secondary' ? colors.border : undefined;
  return (
    <APressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!dim, busy: !!loading }}
      disabled={dim}
      onPress={onPress}
      onPressIn={sq.onPressIn}
      onPressOut={sq.onPressOut}
      {...handlers}
      style={[
        styles.btn,
        {
          minHeight: compact ? SIZE.buttonCompact : SIZE.button,
          paddingHorizontal: compact ? 12 : 18,
          backgroundColor: hovered && hoverBg ? hoverBg : bg,
          borderWidth: variant === 'secondary' ? HAIRLINE : 0,
          borderColor: colors.border,
          opacity: dim ? 0.45 : hovered && !hoverBg ? 0.85 : 1,
        },
        compact ? { marginVertical: 2 } : null,
        full ? { alignSelf: 'stretch' } : null,
        { transform: [{ scale: sq.scale }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {Icon ? <Icon size={16} color={fg} strokeWidth={1.5} /> : null}
          <Text size={14} weight="medium" style={{ color: fg }}>
            {label}
          </Text>
        </>
      )}
    </APressable>
  );
}

/** Icon-only button (`box` px square, default 40; hit area padded to 44). `label` is required (screen readers). */
export function IconButton({ icon: Icon, label, onPress, color, badge, disabled, size = 16, box = 40, active }: { icon: LucideIcon; label: string; onPress?: () => void; color?: string; badge?: number | boolean; disabled?: boolean; size?: number; box?: number; /** Pressed-open look (e.g. while its menu is open). */ active?: boolean }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const sq = useSquish();
  const slop = Math.max(0, Math.round((44 - box) / 2));
  return (
    <APressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, expanded: active }}
      disabled={disabled}
      hitSlop={slop}
      onPress={onPress}
      onPressIn={sq.onPressIn}
      onPressOut={sq.onPressOut}
      {...handlers}
      style={{ width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.surface2 : hovered ? colors.accentSoft : 'transparent', opacity: disabled ? 0.4 : 1, transform: [{ scale: sq.scale }] }}>
      <Icon size={size} color={color ?? colors.text2} strokeWidth={1.5} />
      {badge ? (
        <View
          style={{ position: 'absolute', top: Math.max(2, box / 2 - 15), right: Math.max(2, box / 2 - 14), minWidth: typeof badge === 'number' ? 15 : 8, height: typeof badge === 'number' ? 15 : 8, borderRadius: 8, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: typeof badge === 'number' ? 3 : 0 }}>
          {typeof badge === 'number' ? (
            <Text size={10} weight="medium" style={{ color: colors.onDanger }} lineHeight={12}>
              {badge > 99 ? '99+' : badge}
            </Text>
          ) : null}
        </View>
      ) : null}
    </APressable>
  );
}

/**
 * Toggle (role=switch): 40x24 pill. Off = grey track + grey knob, on = accent (near-black / white in dark) track + white
 * knob; the knob slides in 150 ms.
 */
export function Switch({ value, onValueChange, disabled, accessibilityLabel }: { value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel: string }) {
  const { colors, name } = useTheme();
  const reduce = useReducedMotion();
  const [t] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    if (reduce) t.setValue(value ? 1 : 0);
    else Animated.timing(t, { toValue: value ? 1 : 0, duration: 150, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [value, t, reduce]);
  const offKnob = name === 'dark' ? '#6B6B6B' : '#7A7A7A';
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={10}
      onPress={() => {
        tick();
        onValueChange(!value);
      }}
      style={[styles.sw, { backgroundColor: value ? colors.accent : colors.surface2, borderColor: value ? colors.accent : colors.border }, disabled && { opacity: 0.5 }]}>
      <Animated.View style={[styles.knob, { backgroundColor: value ? colors.onAccent : offKnob, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, 17] }) }] }]} />
    </Pressable>
  );
}

type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger';
/** Quiet pill: hairline ring on the surface tint, coloured icon + label. Always has text (never colour-only). */
export function Badge({ label, tone = 'neutral', icon: Icon }: { label: string; tone?: Tone; icon?: LucideIcon }) {
  const { colors } = useTheme();
  const fg = { neutral: colors.muted, accent: colors.text, ok: colors.ok, warn: colors.warn, danger: colors.danger }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
      {Icon ? <Icon size={12} color={fg} strokeWidth={1.5} /> : null}
      <Text size={12} weight="medium" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: HAIRLINE, backgroundColor: colors.divider, marginHorizontal: inset }} />;
}

/** Small muted helper text. */
export function Note({ children, style, align }: { children: ReactNode; style?: StyleProp<ViewStyle>; align?: 'center' | 'right' }) {
  const inset = useBleedInset();
  return (
    <View style={[inset ? { paddingHorizontal: inset } : null, style]}>
      <Text variant="caption" color="muted" align={align}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  feature: { borderRadius: radius.feature, padding: 20 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, borderWidth: HAIRLINE, paddingVertical: 6, paddingHorizontal: 14, minHeight: 30 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.pill, alignSelf: 'flex-start' },
  sw: { width: 40, height: 24, borderRadius: 12, justifyContent: 'center', borderWidth: HAIRLINE },
  knob: { position: 'absolute', left: 3, width: 16, height: 16, borderRadius: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingHorizontal: 9, borderRadius: radius.pill, borderWidth: HAIRLINE, alignSelf: 'flex-start' },
});
