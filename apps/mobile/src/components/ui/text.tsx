import { Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { fonts, typeScale, type Palette, type StatusKey } from '@/theme/tokens';

export type TextColor = 'text' | 'text2' | 'muted' | 'accentInk' | 'accent' | 'onAccent' | 'danger' | 'ok' | 'warn' | 'onDanger' | `status.${StatusKey}`;
type Weight = 'regular' | 'medium' | 'semibold' | 'bold';
export type TextVariant = keyof typeof typeScale;

const VARIANTS: Record<TextVariant, { size: number; lineHeight: number; weight: Weight; serif?: boolean }> = {
  caption: { size: 12, lineHeight: 16, weight: 'regular' },
  meta: { size: 13, lineHeight: 18, weight: 'regular' },
  body: { size: 15, lineHeight: 22, weight: 'regular' },
  rowTitle: { size: 17, lineHeight: 23, weight: 'semibold' },
  section: { size: 20, lineHeight: 26, weight: 'semibold', serif: true },
  screenTitle: { size: 28, lineHeight: 34, weight: 'semibold', serif: true },
  hero: { size: 40, lineHeight: 46, weight: 'semibold', serif: true },
};

export type AppTextProps = TextProps & {
  /** Preset from the type scale (size + line height + weight + face). Explicit props below override it. */
  variant?: TextVariant;
  size?: number;
  weight?: Weight;
  color?: TextColor;
  lineHeight?: number;
  /** Serif display face (headings). Set automatically by section/screenTitle/hero variants. */
  serif?: boolean;
  align?: TextStyle['textAlign'];
};

export function resolveColor(colors: Palette, c: TextColor): string {
  if (c.startsWith('status.')) return colors.status[c.slice(7) as StatusKey];
  return colors[c as keyof Palette] as string;
}

/** The one text component. Never use RN `Text` directly (it would skip the theme and fonts). */
export function Text({ variant, size, weight, color = 'text', lineHeight, serif, align, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const v = variant ? VARIANTS[variant] : null;
  const w = weight ?? v?.weight ?? 'regular';
  const useSerif = serif ?? v?.serif ?? false;
  const family = useSerif ? (w === 'bold' ? fonts.displayBold : fonts.display) : fonts[w];
  const s = size ?? v?.size ?? 15;
  const base: TextStyle = {
    fontFamily: family,
    fontSize: s,
    color: resolveColor(colors, color),
    lineHeight: lineHeight ?? v?.lineHeight ?? Math.round(s * 1.4),
    ...(align ? { textAlign: align } : null),
  };
  return <RNText {...rest} style={[base, style]} />;
}

/** Small uppercase label ("DUE THIS WEEK"). */
export function Tag({ style, color = 'muted', ...rest }: AppTextProps) {
  return <Text size={11} weight="semibold" color={color} accessibilityRole="header" style={[{ letterSpacing: 0.9, textTransform: 'uppercase' }, style]} {...rest} />;
}
