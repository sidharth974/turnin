/**
 * Turnin design tokens (design v3: ElevenLabs-style). Everything visual comes from here: change tokens, not screens.
 * Eggshell paper + near-black ink, hairline rings instead of shadows, brand colours only as small marks. Inter only.
 */
export type ThemeName = 'light' | 'dark';

/** Named assignment/submission status colours (never used alone: StatusPill pairs them with an icon + label). */
export type StatusKey = 'draft' | 'submitted' | 'late' | 'graded' | 'missing' | 'returned' | 'excused';
export const STATUS_KEYS: readonly StatusKey[] = ['draft', 'submitted', 'late', 'graded', 'missing', 'returned', 'excused'] as const;

export type Palette = {
  /** Screen background (eggshell in light mode, near-black in dark). */
  bg: string;
  /** Sheets, dialogs and sticky bars. */
  surface: string;
  /** Inputs, chips, hover and pressed rows. */
  surface2: string;
  /** Hairline rings around inputs, buttons and chips. */
  border: string;
  /** Hairline dividers between rows (a touch quieter than `border`). */
  divider: string;
  text: string;
  text2: string;
  muted: string;
  /** Fill for primary buttons / selected chips: black in light mode, white in dark. Text on it is `onAccent`. */
  accent: string;
  onAccent: string;
  /** Accent used as text or icon on `bg`/`surface` (contrast >= 4.5:1). */
  accentInk: string;
  /** Subtle tint of the accent for the active nav pill / selected rows. */
  accentSoft: string;
  /** Links, focus ring and informational marks (ElevenLabs blue). */
  link: string;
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
    bg: '#FDFCFC',
    surface: '#FDFCFC',
    surface2: '#F5F3F1',
    border: '#E0DFDD',
    divider: '#EBE8E4',
    text: '#0A0A0A',
    text2: '#404040',
    // Brand muted is #737373 (4.3:1 on surface2); this is the nearest value that passes 4.5:1 on every surface.
    muted: '#6E6E6E',
    link: '#0A59D2',
    ok: '#4A7A00',
    warn: '#B54500',
    danger: '#D8132A',
    onDanger: '#FFFFFF',
    status: {
      draft: '#6E6E6E',
      submitted: '#0A59D2',
      late: '#C23B00',
      graded: '#4A7A00',
      missing: '#D8132A',
      returned: '#B54500',
      excused: '#5248F0',
    },
    scrim: 'rgba(10, 10, 10, 0.4)',
  },
  dark: {
    bg: '#0A0A0A',
    surface: '#121212',
    surface2: '#171717',
    border: '#262626',
    divider: '#1D1D1D',
    text: '#FAFAFA',
    text2: '#D4D4D4',
    muted: '#A3A3A3',
    link: '#5B9BFF',
    ok: '#8FCB1F',
    warn: '#FF7A3D',
    danger: '#FF6B78',
    onDanger: '#0A0A0A',
    status: {
      draft: '#A3A3A3',
      submitted: '#5B9BFF',
      late: '#FF7A3D',
      graded: '#8FCB1F',
      missing: '#FF6B78',
      returned: '#FF7A3D',
      excused: '#8C85FF',
    },
    scrim: 'rgba(0, 0, 0, 0.6)',
  },
};

/** User-selectable accent. `black` (white in dark mode) is the ElevenLabs default; `blue` is the brand blue. */
export type AccentId = 'black' | 'blue';
type AccentSpec = {
  label: string;
  /** Swatch shown in the picker (the light-mode accent). */
  light: { accent: string; onAccent: string; ink: string };
  dark: { accent: string; onAccent: string; ink: string };
};

export const accentThemes: Record<AccentId, AccentSpec> = {
  black: { label: 'Black', light: { accent: '#0A0A0A', onAccent: '#FFFFFF', ink: '#0A0A0A' }, dark: { accent: '#FAFAFA', onAccent: '#0A0A0A', ink: '#FAFAFA' } },
  blue: { label: 'Blue', light: { accent: '#0A59D2', onAccent: '#FFFFFF', ink: '#0A59D2' }, dark: { accent: '#5B9BFF', onAccent: '#0A0A0A', ink: '#5B9BFF' } },
};
export const ACCENT_IDS = Object.keys(accentThemes) as AccentId[];
export const DEFAULT_ACCENT: AccentId = 'black';
export const isAccentId = (v: unknown): v is AccentId => typeof v === 'string' && v in accentThemes;

/** The ElevenLabs brand colours. Assigned per course: dots, avatars, progress rings. Never large fills. */
export type CourseColorId = 'blue' | 'red' | 'orange' | 'green' | 'teal' | 'purple' | 'sky';
export type CourseColor = {
  id: CourseColorId;
  /** Full-strength fill (dot, small tile, ring). */
  solid: string;
  /** Pale tint for chips/rows/backgrounds. */
  soft: string;
  /** Readable as text/icon on `bg` / `surface` (contrast >= 4.5:1). */
  ink: string;
  /** Readable text/icon colour ON `solid` (white or near-black, whichever contrasts more). */
  onSolid: string;
};
const cc = (id: CourseColorId, solid: string, soft: string, ink: string, onSolid: string): CourseColor => ({ id, solid, soft, ink, onSolid });
export const courseColors: Record<ThemeName, Record<CourseColorId, CourseColor>> = {
  light: {
    blue: cc('blue', '#0A59D2', '#E7EEFA', '#0A59D2', '#FFFFFF'),
    red: cc('red', '#F41A2F', '#FDE8EA', '#D8132A', '#0A0A0A'),
    orange: cc('orange', '#FF4704', '#FFEDE5', '#C23B00', '#0A0A0A'),
    green: cc('green', '#76B900', '#EFF6E0', '#4A7A00', '#0A0A0A'),
    teal: cc('teal', '#00CCBC', '#E0F8F6', '#007F75', '#0A0A0A'),
    purple: cc('purple', '#635BFF', '#EEEDFF', '#5248F0', '#FFFFFF'),
    sky: cc('sky', '#2B7FFF', '#E8F1FF', '#1F66E0', '#0A0A0A'),
  },
  dark: {
    blue: cc('blue', '#2F6BDB', 'rgba(91, 155, 255, 0.16)', '#5B9BFF', '#FFFFFF'),
    red: cc('red', '#F41A2F', 'rgba(255, 107, 120, 0.16)', '#FF6B78', '#0A0A0A'),
    orange: cc('orange', '#FF4704', 'rgba(255, 122, 61, 0.16)', '#FF7A3D', '#0A0A0A'),
    green: cc('green', '#76B900', 'rgba(143, 203, 31, 0.16)', '#8FCB1F', '#0A0A0A'),
    teal: cc('teal', '#00CCBC', 'rgba(25, 214, 199, 0.16)', '#19D6C7', '#0A0A0A'),
    purple: cc('purple', '#635BFF', 'rgba(140, 133, 255, 0.16)', '#8C85FF', '#FFFFFF'),
    sky: cc('sky', '#2B7FFF', 'rgba(107, 163, 255, 0.16)', '#6BA3FF', '#0A0A0A'),
  },
};
export const COURSE_COLOR_IDS = Object.keys(courseColors.light) as CourseColorId[];
/** Ids of the previous (Classroom) palette still found in data and call sites. */
const LEGACY_COURSE_COLORS: Record<string, CourseColorId> = { amber: 'orange', pink: 'red', indigo: 'blue', rose: 'red', slate: 'sky', forest: 'green' };

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Resolve any course colour key into one of the 7 brand course colours (pure).
 * Accepts: a colour id ('teal'), a hex ('#12B5CB', snaps to the nearest course colour), a number (palette index) or any
 * string such as a course id (stable hash -> palette slot). Null/undefined -> blue. Old Classroom ids (amber, pink...) map to the nearest brand colour.
 */
export function courseColor(key: string | number | null | undefined, mode: ThemeName = 'light'): CourseColor {
  const set = courseColors[mode];
  if (key === null || key === undefined || key === '') return set.blue;
  if (typeof key === 'number') {
    const n = COURSE_COLOR_IDS.length;
    return set[COURSE_COLOR_IDS[((Math.trunc(key) % n) + n) % n]];
  }
  const k = key.trim();
  const lower = k.toLowerCase() as CourseColorId;
  if (lower in set) return set[lower];
  if (lower in LEGACY_COURSE_COLORS) return set[LEGACY_COURSE_COLORS[lower]];
  if (/^#?[0-9a-f]{6}$/i.test(k) || /^#?[0-9a-f]{3}$/i.test(k)) {
    const [r, g, b] = hexToRgb(k.startsWith('#') ? k : `#${k}`);
    let best = COURSE_COLOR_IDS[0];
    let bestD = Infinity;
    for (const id of COURSE_COLOR_IDS) {
      const [r2, g2, b2] = hexToRgb(courseColors.light[id].solid);
      const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return set[best];
  }
  let h = 0;
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return set[COURSE_COLOR_IDS[h % COURSE_COLOR_IDS.length]];
}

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
  return { ...base, accent: a.accent, onAccent: a.onAccent, accentInk: a.ink, accentSoft: withAlpha(a.accent, name === 'dark' ? 0.1 : 0.06) };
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

export const radius = { card: 16, feature: 16, field: 12, thumb: 10, media: 14, bar: 12, sheet: 20, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Minimum touch target (px). */
export const TOUCH = 44;
/** Compact control heights (AI Studio sized): nav/menu rows, pill buttons, fields. Hit areas stay 44 via hitSlop. */
export const SIZE = { row: 40, navRow: 36, menuRow: 40, button: 40, buttonCompact: 32, field: 40, topBar: 52, icon: 16, iconNav: 18 } as const;
/** Side panel / drawer width: min(86% of the window, 360). */
export const DRAWER_MAX = 360;
/** Side padding of a screen body on narrow layouts. */
export const GUTTER = 24;
/** Side padding of a screen body on wide layouts. */
export const GUTTER_WIDE = 48;
/** Gap between sections. */
export const SECTION_GAP = 32;

/** Inter only. ElevenLabs' display face is proprietary, so headings use Inter Light. Semibold/bold map to Medium (no heavy weights). */
export const fonts = {
  light: 'Inter_300Light',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_500Medium',
  bold: 'Inter_500Medium',
  display: 'Inter_300Light',
  displayBold: 'Inter_400Regular',
} as const;

/** Type scale (compact, AI Studio sized): 12 caption, 13 meta, 14 body, 14/500 row title, 16/500 section, 18 sheet/dialog/top-bar title, 28/300 content heading, 48 hero. */
export const typeScale = {
  caption: { size: 12, lineHeight: 16 },
  meta: { size: 13, lineHeight: 18 },
  body: { size: 14, lineHeight: 20 },
  rowTitle: { size: 14, lineHeight: 20 },
  section: { size: 16, lineHeight: 24 },
  sheetTitle: { size: 18, lineHeight: 24 },
  screenTitle: { size: 28, lineHeight: 34 },
  hero: { size: 48, lineHeight: 54 },
} as const;

/** Motion: subtle fade + rise, 450 ms ease-out (cubic-bezier .22,1,.36,1), 60 ms stagger, 150 ms presses. */
export const motion = {
  ease: [0.22, 1, 0.36, 1] as const,
  enter: 450,
  stagger: 60,
  maxStagger: 8,
  rise: 10,
  press: 150,
  pressScale: 0.98,
  sheet: 360,
} as const;

export const BREAKPOINT_WIDE = 900;
/** Max content width of a page on wide screens. `narrow` suits forms, `reading` long text, the rest fill up to 1100. */
export const CONTENT_MAX = { narrow: 640, reading: 680, default: 1100, wide: 1100 } as const;
