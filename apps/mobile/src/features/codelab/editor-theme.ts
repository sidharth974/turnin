import type { EditorTheme } from './editor-src/protocol';
import { withAlpha, type Palette, type ThemeName } from '@/theme/tokens';

export const EDITOR_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Roboto Mono', 'Courier New', monospace";

/** Map the app palette to the editor's colours (tokens only; no colours of its own). */
export function editorThemeFor(colors: Palette, mode: ThemeName): EditorTheme {
  return {
    dark: mode === 'dark',
    fontFamily: EDITOR_FONT,
    bg: colors.surface,
    surface: colors.surface2,
    surface2: colors.surface2,
    border: colors.border,
    text: colors.text,
    muted: colors.muted,
    accent: colors.accentInk,
    accentSoft: withAlpha(colors.accentInk, mode === 'dark' ? 0.14 : 0.08),
    selection: withAlpha(colors.accentInk, mode === 'dark' ? 0.34 : 0.22),
    danger: colors.danger,
    keyword: colors.accentInk,
    string: colors.ok,
    number: colors.warn,
    comment: colors.muted,
    fn: colors.text,
    type: colors.status.returned,
    operator: colors.text2,
  };
}
