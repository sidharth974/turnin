import type { EditorTheme } from './editor-src/protocol';
import { withAlpha, type Palette, type ThemeName } from '@/theme/tokens';

export const EDITOR_FONT = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, 'Roboto Mono', 'Courier New', monospace";

/** Map the app palette to the editor's colours (tokens only; no colours of its own). Quiet: ink caret, blue only for keywords. */
export function editorThemeFor(colors: Palette, mode: ThemeName): EditorTheme {
  return {
    dark: mode === 'dark',
    fontFamily: EDITOR_FONT,
    bg: colors.bg,
    surface: colors.bg,
    surface2: colors.surface2,
    border: colors.border,
    text: colors.text,
    muted: colors.muted,
    accent: colors.text,
    accentSoft: withAlpha(colors.text, 0.05),
    selection: withAlpha(colors.link, mode === 'dark' ? 0.32 : 0.18),
    danger: colors.danger,
    keyword: colors.link,
    string: colors.ok,
    number: colors.warn,
    comment: colors.muted,
    fn: colors.text,
    type: colors.text2,
    operator: colors.text2,
  };
}
