import { resolveTheme } from '@/theme/resolve';
import { ACCENT_IDS, buildPalette, contrast, STATUS_KEYS, withAlpha, type ThemeName } from '@/theme/tokens';

const modes: ThemeName[] = ['light', 'dark'];

describe('contrast (WCAG AA 4.5:1)', () => {
  for (const mode of modes) {
    it(`${mode}: body, secondary and muted text on bg and surface`, () => {
      const p = buildPalette(mode, 'indigo');
      for (const bg of [p.bg, p.surface, p.surface2]) {
        expect(contrast(p.text, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.text2, bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(p.muted, p.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.muted, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.muted, p.surface2)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: status, ok, warn, danger colours on bg and surface`, () => {
      const p = buildPalette(mode, 'indigo');
      for (const k of STATUS_KEYS) {
        expect(contrast(p.status[k], p.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.status[k], p.surface)).toBeGreaterThanOrEqual(4.5);
      }
      for (const c of [p.ok, p.warn, p.danger]) {
        expect(contrast(c, p.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c, p.surface)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(p.onDanger, p.danger)).toBeGreaterThanOrEqual(4.5);
    });
    for (const id of ACCENT_IDS) {
      it(`${mode}/${id}: onAccent on accent and accentInk on surfaces`, () => {
        const p = buildPalette(mode, id);
        expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accentInk, p.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accentInk, p.surface)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe('helpers', () => {
  it('withAlpha', () => {
    expect(withAlpha('#3F4BD8', 0.5)).toBe('rgba(63, 75, 216, 0.5)');
    expect(withAlpha('#fff', 1)).toBe('rgba(255, 255, 255, 1)');
  });
  it('resolveTheme', () => {
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('system', null)).toBe('light');
    expect(resolveTheme('dark', 'light')).toBe('dark');
  });
  it('default accent is the Turnin indigo', () => {
    expect(buildPalette('light', 'indigo').accent).toBe('#3F4BD8');
  });
});
