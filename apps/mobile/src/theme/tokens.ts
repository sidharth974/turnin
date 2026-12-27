/**
 * Turnin design tokens. Everything visual comes from here: change tokens, not screens.
 * Calm and academic: warm paper background, ink text, flat surfaces, a single accent per row.
 */
export type ThemeName = 'light' | 'dark';

/** Named assignment/submission status colours (never used alone: StatusPill pairs them with an icon + label). */
export type StatusKey = 'draft' | 'submitted' | 'late' | 'graded' | 'missing' | 'returned' | 'excused';
export const STATUS_KEYS: readonly StatusKey[] = ['draft', 'submitted', 'late', 'graded', 'missing', 'returned', 'excused'] as const;

export type Palette = {
  /** Screen background (warm paper in light mode). */
  bg: string;
  /** Flat cards and rows. */
  surface: string;
  /** Inputs, chips, pressed rows. */
  surface2: string;
  /** Hairlines and dividers only (surfaces are not boxed with borders). */
  border: string;
  text: string;
  text2: string;
  muted: string;
  /** Fill for primary buttons / selected chips. Text on it is `onAccent`. */
  accent: string;
  onAccent: string;
  /** Accent used as text or icon on `bg`/`surface` (contrast >= 4.5:1). */
  accentInk: string;
  /** Soft tint of the accent for selected rows / highlights. */
  accentSoft: string;
  ok: string;
  warn: string;
  danger: string;
  /** Text colour on a `danger` fill. */
  onDanger: string;
  status: Record<StatusKey, string>;
  scrim: string;
};

export const palettes: Record<ThemeName, Omit<Palette, 'accent' | 'onAccent' | 'accentInk' | 'accentSoft'>> = {
  light: {
    bg: '#FAF8F4',
    surface: '#FFFFFF',
    surface2: '#F1EEE7',
    border: '#E6E1D6',
    text: '#1B1A17',
    text2: '#36342F',
    muted: '#6A665D',
    ok: '#16794C',
    warn: '#9A5A06',
    danger: '#B42318',
    onDanger: '#FFFFFF',
    status: {
      draft: '#5B6472',
      submitted: '#1D5FD1',
      late: '#B45309',
      graded: '#16794C',
      missing: '#B42318',
      returned: '#7A3FD0',
      excused: '#5B6472',
    },
    scrim: 'rgba(27, 26, 23, 0.42)',
  },
  dark: {
    bg: '#14151A',
    surface: '#1C1D24',
    surface2: '#262830',
    border: '#2E3039',
    text: '#F3F1EC',
    text2: '#D9D6CE',
    muted: '#9A9CAA',
    ok: '#5FD39A',
    warn: '#F5B544',
    danger: '#FF7B73',
    onDanger: '#2A0705',
    status: {
      draft: '#A5ADBB',
      submitted: '#7FB0FF',
      late: '#FF9A6B',
      graded: '#5FD39A',
      missing: '#FF7B73',
      returned: '#B995FF',
      excused: '#A5ADBB',
    },
    scrim: 'rgba(0, 0, 0, 0.6)',
  },
};

export type AccentId = 'indigo' | 'teal' | 'forest' | 'amber' | 'rose' | 'slate';
type AccentSpec = {
  label: string;
  light: { accent: string; onAccent: string; ink: string };
  dark: { accent: string; onAccent: string; ink: string };
};

export const accentThemes: Record<AccentId, AccentSpec> = {
  indigo: { label: 'Indigo', light: { accent: '#3F4BD8', onAccent: '#FFFFFF', ink: '#3340C2' }, dark: { accent: '#7C86FF', onAccent: '#0E1030', ink: '#A3AAFF' } },
  teal: { label: 'Teal', light: { accent: '#0F766E', onAccent: '#FFFFFF', ink: '#0F766E' }, dark: { accent: '#2DD4BF', onAccent: '#04201C', ink: '#5EEAD4' } },
  forest: { label: 'Forest', light: { accent: '#2F6B3F', onAccent: '#FFFFFF', ink: '#2F6B3F' }, dark: { accent: '#6FCF8A', onAccent: '#08210F', ink: '#8FE0A6' } },
  amber: { label: 'Amber', light: { accent: '#B45309', onAccent: '#FFFFFF', ink: '#A04A07' }, dark: { accent: '#F5B544', onAccent: '#2A1900', ink: '#FBCB74' } },
  rose: { label: 'Rose', light: { accent: '#BE1E4D', onAccent: '#FFFFFF', ink: '#B01B47' }, dark: { accent: '#FF7A9C', onAccent: '#330713', ink: '#FF9DB7' } },
  slate: { label: 'Slate', light: { accent: '#334155', onAccent: '#FFFFFF', ink: '#334155' }, dark: { accent: '#A8B3C7', onAccent: '#10151F', ink: '#C3CCDB' } },
};
export const ACCENT_IDS = Object.keys(accentThemes) as AccentId[];
export const DEFAULT_ACCENT: AccentId = 'indigo';
export const isAccentId = (v: unknown): v is AccentId => typeof v === 'string' && v in accentThemes;

/** `#rrggbb` + alpha (0..1) -> rgba string. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Build the complete palette for a mode + accent. */
export function buildPalette(name: ThemeName, accent: AccentId): Palette {
  const base = palettes[name];
  const a = accentThemes[accent][name];
  return { ...base, accent: a.accent, onAccent: a.onAccent, accentInk: a.ink, accentSoft: withAlpha(a.accent, name === 'dark' ? 0.18 : 0.1) };
}

/** Contrast ratio (WCAG) between two `#rrggbb` colours. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.replace('#', ''), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export const radius = { card: 18, field: 12, thumb: 12, media: 14, bar: 12, sheet: 24, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Minimum touch target (px). */
export const TOUCH = 44;
/** Side padding of a screen body on narrow layouts. */
export const GUTTER = 16;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  /** Serif display face used for headings. */
  display: 'SourceSerif4_600SemiBold',
  displayBold: 'SourceSerif4_700Bold',
} as const;

/** Type scale: 12 caption, 13 meta, 15 body, 17 row title, 20 section, 28 screen title. */
export const typeScale = {
  caption: { size: 12, lineHeight: 16 },
  meta: { size: 13, lineHeight: 18 },
  body: { size: 15, lineHeight: 22 },
  rowTitle: { size: 17, lineHeight: 23 },
  section: { size: 20, lineHeight: 26 },
  screenTitle: { size: 28, lineHeight: 34 },
  hero: { size: 40, lineHeight: 46 },
} as const;

export const BREAKPOINT_WIDE = 900;
/** Max content width of a page on wide screens. */
export const CONTENT_MAX = { reading: 720, default: 880, wide: 1120 } as const;
