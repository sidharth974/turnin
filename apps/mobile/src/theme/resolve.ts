import type { ThemeName } from '@/theme/tokens';

export type ThemePref = 'system' | 'light' | 'dark';

export const isThemePref = (v: unknown): v is ThemePref => v === 'system' || v === 'dark' || v === 'light';

/** Resolve the stored preference + OS scheme into a concrete mode (pure, tested). */
export function resolveTheme(pref: ThemePref, system: string | null | undefined): ThemeName {
  if (pref === 'system') return system === 'dark' ? 'dark' : 'light';
  return pref;
}
