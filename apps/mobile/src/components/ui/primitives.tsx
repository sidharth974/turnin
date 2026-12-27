import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { createContext, useContext, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { APressable, useHover, useSquish } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { GUTTER, radius, TOUCH, withAlpha } from '@/theme/tokens';

/** Horizontal padding of the current screen body; lets full-bleed rows/banners cancel it. Set by ScreenScaffold. */
/** 1 px hairline on web, 2 hairlines on native (crisp but visible). */
export const HAIRLINE = Platform.OS === 'web' ? 1 : StyleSheet.hairlineWidth * 2;

export const PadContext = createContext<number>(GUTTER);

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
    feature ? { backgroundColor: hovered && pressable ? withAlpha(colors.text, 0.08) : colors.surface2 } : pressable ? { paddingVertical: 8, borderRadius: radius.field, backgroundColor: hovered ? colors.surface2 : 'transparent' } : null,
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
  const sq = useSquish(0.94);
  const { hovered, handlers } = useHover();
  const fg = selected ? colors.accentInk : colors.text2;
  const content = (
    <>
      {Icon ? <Icon size={14} color={fg} strokeWidth={2} /> : null}
      <Text size={13} weight={selected ? 'semibold' : 'medium'} style={{ color: fg }}>
        {label}
      </Text>
      {trailing}
    </>
  );
  const s = [styles.chip, { backgroundColor: selected ? colors.accentSoft : hovered ? withAlpha(colors.text, 0.1) : colors.surface2, opacity: disabled ? 0.5 : 1 }, style];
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
  /** Smaller padding; still keeps a 44 px hit area. */
  compact?: boolean;
  /** Stretch to the container width. */
  full?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', loading, disabled, icon: Icon, compact, full, accessibilityLabel, style }: ButtonProps) {
  const { colors } = useTheme();
  const sq = useSquish(0.97);
  const { hovered, handlers } = useHover();
  const dim = disabled || loading;
  const bg =
    variant === 'primary' ? colors.accent : variant === 'danger' ? colors.danger : variant === 'secondary' ? colors.accentSoft : 'transparent';
  const fg = variant === 'primary' ? colors.onAccent : variant === 'danger' ? colors.onDanger : colors.accentInk;
  const hoverBg =
    variant === 'ghost' ? colors.accentSoft : variant === 'secondary' ? withAlpha(colors.accent, 0.18) : undefined;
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
        { minHeight: compact ? 36 : TOUCH, paddingHorizontal: compact ? 14 : 20, backgroundColor: hovered && hoverBg ? hoverBg : bg, opacity: dim ? 0.5 : hovered && !hoverBg ? 0.9 : 1 },
        compact ? { marginVertical: 4 } : null,
        full ? { alignSelf: 'stretch' } : null,
        { transform: [{ scale: sq.scale }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {Icon ? <Icon size={compact ? 15 : 17} color={fg} strokeWidth={2} /> : null}
          <Text size={compact ? 13 : 15} weight="semibold" style={{ color: fg }}>
            {label}
          </Text>
        </>
      )}
    </APressable>
  );
}

/** Icon-only button with a 44 px hit area. `label` is required (screen readers). */
export function IconButton({ icon: Icon, label, onPress, color, badge, disabled, size = 20 }: { icon: LucideIcon; label: string; onPress?: () => void; color?: string; badge?: number | boolean; disabled?: boolean; size?: number }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const sq = useSquish(0.92);
  return (
    <APressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={sq.onPressIn}
      onPressOut={sq.onPressOut}
      {...handlers}
      style={{ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? colors.surface2 : 'transparent', opacity: disabled ? 0.4 : 1, transform: [{ scale: sq.scale }] }}>
      <Icon size={size} color={color ?? colors.text} strokeWidth={1.9} />
      {badge ? (
        <View
          style={{ position: 'absolute', top: 5, right: 4, minWidth: typeof badge === 'number' ? 18 : 9, height: typeof badge === 'number' ? 18 : 9, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: typeof badge === 'number' ? 4 : 0 }}>
          {typeof badge === 'number' ? (
            <Text size={10} weight="bold" style={{ color: colors.onDanger }} lineHeight={12}>
              {badge > 99 ? '99+' : badge}
            </Text>
          ) : null}
        </View>
      ) : null}
    </APressable>
  );
}

export function Switch({ value, onValueChange, disabled, accessibilityLabel }: { value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel: string }) {
  const { colors } = useTheme();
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
      style={[styles.sw, { backgroundColor: value ? colors.accent : colors.border }, disabled && { opacity: 0.5 }]}>
      <View style={[styles.knob, value ? { right: 3, backgroundColor: colors.onAccent } : { left: 3, backgroundColor: colors.surface }]} />
    </Pressable>
  );
}

type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger';
/** Small tinted label; always has text (never colour-only). */
export function Badge({ label, tone = 'neutral', icon: Icon }: { label: string; tone?: Tone; icon?: LucideIcon }) {
  const { colors } = useTheme();
  const fg = { neutral: colors.muted, accent: colors.accentInk, ok: colors.ok, warn: colors.warn, danger: colors.danger }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: withAlpha(fg, 0.12) }]}>
      {Icon ? <Icon size={12} color={fg} strokeWidth={2.2} /> : null}
      <Text size={12} weight="semibold" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: HAIRLINE, backgroundColor: colors.border, marginLeft: inset }} />;
}

/** Small muted helper text. */
export function Note({ children, style, align }: { children: ReactNode; style?: StyleProp<ViewStyle>; align?: 'center' | 'right' }) {
  return (
    <View style={style}>
      <Text variant="caption" color="muted" align={align}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  feature: { borderRadius: radius.feature, padding: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 14, minHeight: 36 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.pill, alignSelf: 'flex-start' },
  sw: { width: 44, height: 26, borderRadius: 13, justifyContent: 'center' },
  knob: { position: 'absolute', top: 3, width: 20, height: 20, borderRadius: 10 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 9, borderRadius: radius.pill, alignSelf: 'flex-start' },
});
