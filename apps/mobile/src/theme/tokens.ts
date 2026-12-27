/**
 * Turnin design tokens. Everything visual comes from here: change tokens, not screens.
 * Flat, full-screen and friendly (Opinion Threads structure, Google Classroom colour). Inter only.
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
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    surface2: '#F1F3F4',
    border: '#DADCE0',
    text: '#202124',
    text2: '#3C4043',
    muted: '#5F6368',
    ok: '#188038',
    // Spec warn is #E37400 (3.1:1 on white); the text-safe orange keeps the same hue and passes 4.5:1.
    warn: '#B06000',
    danger: '#D93025',
    onDanger: '#FFFFFF',
    status: {
      draft: '#5F6368',
      submitted: '#1967D2',
      late: '#B06000',
      graded: '#188038',
      missing: '#D93025',
      returned: '#946200',
      excused: '#8430CE',
    },
    scrim: 'rgba(32, 33, 36, 0.4)',
  },
  dark: {
    bg: '#0B0C10',
    surface: '#13151C',
    surface2: '#191C26',
    border: '#242735',
    text: '#F2F3F7',
    text2: '#D6D8E2',
    muted: '#9AA0B4',
    ok: '#81C995',
    warn: '#FDD663',
    danger: '#F28B82',
    onDanger: '#2A0705',
    status: {
      draft: '#A5ADBB',
      submitted: '#8AB4F8',
      late: '#FCAD70',
      graded: '#81C995',
      missing: '#F28B82',
      returned: '#FDD663',
      excused: '#D7AEFB',
    },
    scrim: 'rgba(0, 0, 0, 0.6)',
  },
};

export type AccentId = 'blue' | 'green' | 'purple' | 'teal' | 'orange' | 'pink' | 'mono';
type AccentSpec = {
  label: string;
  /** Swatch shown in the picker (the light-mode accent). */
  light: { accent: string; onAccent: string; ink: string };
  dark: { accent: string; onAccent: string; ink: string };
};

export const accentThemes: Record<AccentId, AccentSpec> = {
  blue: { label: 'Blue', light: { accent: '#1A73E8', onAccent: '#FFFFFF', ink: '#1967D2' }, dark: { accent: '#8AB4F8', onAccent: '#0B0C10', ink: '#8AB4F8' } },
  green: { label: 'Green', light: { accent: '#188038', onAccent: '#FFFFFF', ink: '#137333' }, dark: { accent: '#81C995', onAccent: '#0B0C10', ink: '#81C995' } },
  purple: { label: 'Purple', light: { accent: '#9334E6', onAccent: '#FFFFFF', ink: '#8430CE' }, dark: { accent: '#D7AEFB', onAccent: '#0B0C10', ink: '#D7AEFB' } },
  teal: { label: 'Teal', light: { accent: '#00796B', onAccent: '#FFFFFF', ink: '#00695C' }, dark: { accent: '#78D9EC', onAccent: '#0B0C10', ink: '#78D9EC' } },
  orange: { label: 'Orange', light: { accent: '#C25100', onAccent: '#FFFFFF', ink: '#B04800' }, dark: { accent: '#FCAD70', onAccent: '#0B0C10', ink: '#FCAD70' } },
  pink: { label: 'Pink', light: { accent: '#C2185B', onAccent: '#FFFFFF', ink: '#B0124F' }, dark: { accent: '#FF8BCB', onAccent: '#0B0C10', ink: '#FF8BCB' } },
  mono: { label: 'Mono', light: { accent: '#202124', onAccent: '#FFFFFF', ink: '#202124' }, dark: { accent: '#F2F3F7', onAccent: '#0B0C10', ink: '#F2F3F7' } },
};
export const ACCENT_IDS = Object.keys(accentThemes) as AccentId[];
export const DEFAULT_ACCENT: AccentId = 'blue';
export const isAccentId = (v: unknown): v is AccentId => typeof v === 'string' && v in accentThemes;

/** Classroom-style course colours. Assigned per course: dots, avatars, banners, progress rings. */
export type CourseColorId = 'blue' | 'green' | 'red' | 'amber' | 'purple' | 'teal' | 'orange' | 'pink';
export type CourseColor = {
  id: CourseColorId;
  /** Full-strength fill (dot, banner, avatar). */
  solid: string;
  /** Pale tint for chips/rows/backgrounds. */
  soft: string;
  /** Readable as text/icon on `bg` / `surface` (contrast >= 4.5:1). */
  ink: string;
  /** Readable text/icon colour ON `solid` (white, or dark ink on light fills like amber). */
  onSolid: string;
};
const cc = (id: CourseColorId, solid: string, soft: string, ink: string, onSolid: string): CourseColor => ({ id, solid, soft, ink, onSolid });
export const courseColors: Record<ThemeName, Record<CourseColorId, CourseColor>> = {
  light: {
    blue: cc('blue', '#1A73E8', '#E8F0FE', '#1967D2', '#FFFFFF'),
    green: cc('green', '#188038', '#E6F4EA', '#137333', '#FFFFFF'),
    red: cc('red', '#D93025', '#FCE8E6', '#C5221F', '#FFFFFF'),
    amber: cc('amber', '#F9AB00', '#FEF7E0', '#8A5A00', '#202124'),
    purple: cc('purple', '#9334E6', '#F3E8FD', '#8430CE', '#FFFFFF'),
    teal: cc('teal', '#12B5CB', '#E4F7FB', '#007B83', '#202124'),
    orange: cc('orange', '#E8710A', '#FEEFE3', '#B04800', '#202124'),
    pink: cc('pink', '#D6197F', '#FDE7F3', '#C01275', '#FFFFFF'),
  },
  dark: {
    blue: cc('blue', '#1A73E8', 'rgba(138, 180, 248, 0.16)', '#8AB4F8', '#FFFFFF'),
    green: cc('green', '#188038', 'rgba(129, 201, 149, 0.16)', '#81C995', '#FFFFFF'),
    red: cc('red', '#D93025', 'rgba(242, 139, 130, 0.16)', '#F28B82', '#FFFFFF'),
    amber: cc('amber', '#F9AB00', 'rgba(253, 214, 99, 0.16)', '#FDD663', '#202124'),
    purple: cc('purple', '#9334E6', 'rgba(215, 174, 251, 0.16)', '#D7AEFB', '#FFFFFF'),
    teal: cc('teal', '#12B5CB', 'rgba(120, 217, 236, 0.16)', '#78D9EC', '#202124'),
    orange: cc('orange', '#E8710A', 'rgba(252, 173, 112, 0.16)', '#FCAD70', '#202124'),
    pink: cc('pink', '#D6197F', 'rgba(255, 139, 203, 0.16)', '#FF8BCB', '#FFFFFF'),
  },
};
export const COURSE_COLOR_IDS = Object.keys(courseColors.light) as CourseColorId[];

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Resolve any course colour key into one of the 8 course colours (pure).
 * Accepts: a colour id ('teal'), a hex ('#12B5CB', snaps to the nearest course colour), a number (palette index) or any
 * string such as a course id (stable hash -> palette slot). Null/undefined -> blue.
 */
export function courseColor(key: string | number | null | undefined, mode: ThemeName = 'light'): CourseColor {
  const set = courseColors[mode];
  if (key === null || key === undefined || key === '') return set.blue;
  if (typeof key === 'number') return set[COURSE_COLOR_IDS[((Math.trunc(key) % 8) + 8) % 8]];
  const k = key.trim();
  const lower = k.toLowerCase() as CourseColorId;
  if (lower in set) return set[lower];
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
  return set[COURSE_COLOR_IDS[h % 8]];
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

export const radius = { card: 16, feature: 16, field: 12, thumb: 12, media: 14, bar: 12, sheet: 16, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Minimum touch target (px). */
export const TOUCH = 44;
/** Side padding of a screen body on narrow layouts. */
export const GUTTER = 16;
/** Side padding of a screen body on wide layouts. */
export const GUTTER_WIDE = 24;
/** Gap between sections. */
export const SECTION_GAP = 24;

/** Inter only (same as Opinion Threads). `display*` are kept for old references and map to Inter bold. */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'Inter_700Bold',
  displayBold: 'Inter_700Bold',
} as const;

/** Type scale: 12 caption, 13 meta, 15 body, 17 row/section title, 20 sheet title, 28 screen title. */
export const typeScale = {
  caption: { size: 12, lineHeight: 16 },
  meta: { size: 13, lineHeight: 18 },
  body: { size: 15, lineHeight: 22 },
  rowTitle: { size: 17, lineHeight: 23 },
  section: { size: 17, lineHeight: 24 },
  sheetTitle: { size: 20, lineHeight: 26 },
  screenTitle: { size: 28, lineHeight: 34 },
  hero: { size: 40, lineHeight: 46 },
} as const;

export const BREAKPOINT_WIDE = 900;
/** Max content width of a page on wide screens. `narrow`/`reading` suit forms and reading, the rest fill up to 1200. */
export const CONTENT_MAX = { narrow: 720, reading: 720, default: 1200, wide: 1200 } as const;
