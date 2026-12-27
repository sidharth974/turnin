import { Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { fonts, typeScale, type Palette, type StatusKey } from '@/theme/tokens';

export type TextColor = 'text' | 'text2' | 'muted' | 'accentInk' | 'accent' | 'onAccent' | 'danger' | 'ok' | 'warn' | 'onDanger' | `status.${StatusKey}`;
type Weight = 'light' | 'regular' | 'medium' | 'semibold' | 'bold';
export type TextVariant = keyof typeof typeScale;

const VARIANTS: Record<TextVariant, { size: number; lineHeight: number; weight: Weight; tracking?: number }> = {
  caption: { size: 12, lineHeight: 16, weight: 'regular' },
  meta: { size: 13, lineHeight: 18, weight: 'regular' },
  body: { size: 14, lineHeight: 20, weight: 'regular' },
  rowTitle: { size: 14, lineHeight: 20, weight: 'medium' },
  section: { size: 16, lineHeight: 24, weight: 'medium', tracking: -0.1 },
  sheetTitle: { size: 18, lineHeight: 24, weight: 'regular', tracking: -0.2 },
  screenTitle: { size: 28, lineHeight: 34, weight: 'light', tracking: -0.56 },
  hero: { size: 48, lineHeight: 54, weight: 'light', tracking: -0.96 },
};

export type AppTextProps = TextProps & {
  /** Preset from the type scale (size + line height + weight + face). Explicit props below override it. */
  variant?: TextVariant;
  size?: number;
  weight?: Weight;
  color?: TextColor;
  lineHeight?: number;
  /** Deprecated no-op: the app is Inter only. Kept so old call sites compile. */
  serif?: boolean;
  align?: TextStyle['textAlign'];
};

export function resolveColor(colors: Palette, c: TextColor): string {
  if (c.startsWith('status.')) return colors.status[c.slice(7) as StatusKey];
  return colors[c as keyof Palette] as string;
}

/** The one text component. Never use RN `Text` directly (it would skip the theme and fonts). */
export function Text({ variant, size, weight, color = 'text', lineHeight, serif: _serif, align, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const v = variant ? VARIANTS[variant] : null;
  const w = weight ?? v?.weight ?? 'regular';
  const family = fonts[w];
  const s = size ?? v?.size ?? 14;
  // Display sizes get tight tracking (-0.02em) like the ElevenLabs headings.
  const tracking = v?.tracking ?? (s >= 24 && (w === 'light' || w === 'regular') ? Math.round(s * -0.02 * 100) / 100 : undefined);
  const base: TextStyle = {
    fontFamily: family,
    fontSize: s,
    color: resolveColor(colors, color),
    lineHeight: lineHeight ?? v?.lineHeight ?? Math.round(s * 1.4),
    ...(tracking !== undefined ? { letterSpacing: tracking } : null),
    ...(align ? { textAlign: align } : null),
  };
  return <RNText {...rest} style={[base, style]} />;
}

/** Small muted label (13/500), e.g. inside forms. No uppercase, no letter-spacing (design v3). */
export function Tag({ style, color = 'muted', ...rest }: AppTextProps) {
  return <Text size={13} weight="medium" color={color} accessibilityRole="header" style={style} {...rest} />;
}
