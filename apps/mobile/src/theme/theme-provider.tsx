import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { isThemePref, resolveTheme, type ThemePref } from '@/theme/resolve';
import { buildPalette, courseColor, DEFAULT_ACCENT, isAccentId, type AccentId, type CourseColor, type Palette, type ThemeName } from '@/theme/tokens';

export type { ThemePref } from '@/theme/resolve';
export const THEME_KEY = 'turnin.theme_pref';
export const ACCENT_KEY = 'turnin.accent';

type ThemeCtx = {
  /** Stored preference: system | light | dark. */
  pref: ThemePref;
  /** Resolved mode actually rendered. */
  name: ThemeName;
  colors: Palette;
  setPref: (p: ThemePref) => void;
  accent: AccentId;
  setAccent: (a: AccentId) => void;
};

const Ctx = createContext<ThemeCtx | null>(null);

export { isThemePref, resolveTheme } from '@/theme/resolve';

/** Web only: keyboard focus ring + native-looking page chrome that follows the accent. */
function useWebChrome(colors: Palette, name: ThemeName) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let el = document.getElementById('turnin-theme-style') as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = 'turnin-theme-style';
      document.head.appendChild(el);
    }
    el.textContent = `
      :focus { outline: none; }
      :focus-visible { outline: 1.5px solid ${colors.link}; outline-offset: 2px; border-radius: 6px; }
      html, body, #root { background: ${colors.bg}; height: 100%; }
      body { color-scheme: ${name}; -webkit-font-smoothing: antialiased; font-family: Inter_400Regular, Inter, system-ui, sans-serif; letter-spacing: -0.003em; }
      a { color: ${colors.link}; }
      ::-webkit-scrollbar { width: 8px; height: 8px; }
      ::-webkit-scrollbar-thumb { background: ${colors.border}; border-radius: 8px; border: 2px solid ${colors.bg}; }
      ::-webkit-scrollbar-thumb:hover { background: ${colors.muted}; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::selection { background: ${colors.link}33; }
      textarea, input { outline: none; }
    `;
    document.documentElement.style.backgroundColor = colors.bg;
  }, [colors, name]);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('light');
  const [accent, setAccentState] = useState<AccentId>(DEFAULT_ACCENT);

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY).then((v) => {
      if (isThemePref(v)) setPrefState(v);
    }).catch(() => {});
    AsyncStorage.getItem(ACCENT_KEY).then((v) => {
      if (isAccentId(v)) setAccentState(v);
    }).catch(() => {});
  }, []);

  const setAccent = useCallback((a: AccentId) => {
    setAccentState(a);
    AsyncStorage.setItem(ACCENT_KEY, a).catch(() => {});
  }, []);
  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(THEME_KEY, p).catch(() => {});
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const name = resolveTheme(pref, system);
    return { pref, name, colors: buildPalette(name, accent), setPref, accent, setAccent };
  }, [pref, system, setPref, accent, setAccent]);

  useWebChrome(value.colors, value.name);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme must be used inside <ThemeProvider>');
  return v;
}

/** Course colour (solid/soft/ink/onSolid) for the current mode. `key` = course id, colour id, hex or index. */
export function useCourseColor(key: string | number | null | undefined): CourseColor {
  const { name } = useTheme();
  return courseColor(key, name);
}
