import { resolveTheme } from '@/theme/resolve';
import { ACCENT_IDS, buildPalette, contrast, COURSE_COLOR_IDS, courseColor, courseColors, fonts, STATUS_KEYS, withAlpha, type ThemeName } from '@/theme/tokens';

const modes: ThemeName[] = ['light', 'dark'];

describe('contrast (WCAG AA 4.5:1)', () => {
  for (const mode of modes) {
    it(`${mode}: body, secondary and muted text on bg and surface`, () => {
      const p = buildPalette(mode, 'black');
      for (const bg of [p.bg, p.surface, p.surface2]) {
        expect(contrast(p.text, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.text2, bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(p.muted, p.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.muted, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.muted, p.surface2)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: status, ok, warn, danger colours on bg and surface`, () => {
      const p = buildPalette(mode, 'black');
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
    it(`${mode}: course colour ink on surfaces, onSolid on solid`, () => {
      const p = buildPalette(mode, 'black');
      for (const id of COURSE_COLOR_IDS) {
        const c = courseColors[mode][id];
        expect(contrast(c.ink, p.bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.ink, p.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.onSolid, c.solid)).toBeGreaterThanOrEqual(4.5);
      }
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
    expect(withAlpha('#1A73E8', 0.5)).toBe('rgba(26, 115, 232, 0.5)');
    expect(withAlpha('#fff', 1)).toBe('rgba(255, 255, 255, 1)');
  });
  it('resolveTheme', () => {
    expect(resolveTheme('system', 'dark')).toBe('dark');
    expect(resolveTheme('system', 'light')).toBe('light');
    expect(resolveTheme('system', null)).toBe('light');
    expect(resolveTheme('dark', 'light')).toBe('dark');
  });
  it('default accent is black on an eggshell page (white on near-black in dark mode)', () => {
    const l = buildPalette('light', 'black');
    expect(l.accent).toBe('#0A0A0A');
    expect(l.onAccent).toBe('#FFFFFF');
    expect(l.bg).toBe('#FDFCFC');
    expect(l.surface2).toBe('#F5F3F1');
    const d = buildPalette('dark', 'black');
    expect(d.bg).toBe('#0A0A0A');
    expect(d.accent).toBe('#FAFAFA');
    expect(d.onAccent).toBe('#0A0A0A');
  });
  it('only the ElevenLabs brand colours are offered', () => {
    expect(COURSE_COLOR_IDS).toEqual(['blue', 'red', 'orange', 'green', 'teal', 'purple', 'sky']);
    expect(ACCENT_IDS).toEqual(['black', 'blue']);
  });
  it('Inter only: display fonts map to Inter', () => {
    expect(Object.values(fonts).every((f) => f.startsWith('Inter_'))).toBe(true);
  });
  it('courseColor resolves ids, hex, indexes and hashes', () => {
    expect(courseColor('teal').solid).toBe('#00CCBC');
    expect(courseColor('#76B900').id).toBe('green');
    expect(courseColor('#0a59d3').id).toBe('blue');
    expect(courseColor(3).id).toBe('green');
    expect(courseColor(-1).id).toBe('sky');
    expect(courseColor('amber').id).toBe('orange');
    expect(courseColor(null).id).toBe('blue');
    expect(courseColor('9f6c-uuid-1').id).toBe(courseColor('9f6c-uuid-1').id);
    expect(courseColor('x', 'dark').solid).toMatch(/^#/);
  });
});
