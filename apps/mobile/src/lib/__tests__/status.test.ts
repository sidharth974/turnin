import { isMyStatus, MY_STATUSES, statusMeta, STATUS_PRIORITY } from '@/lib/status';
import { STATUS_KEYS } from '@/theme/tokens';

describe('statusMeta', () => {
  it('covers every status with label, token and icon', () => {
    for (const s of MY_STATUSES) {
      const m = statusMeta(s);
      expect(m.label.length).toBeGreaterThan(2);
      expect(STATUS_KEYS).toContain(m.token);
      expect(m.icon).toBeTruthy();
      expect(STATUS_PRIORITY[s]).toBeGreaterThanOrEqual(0);
    }
  });
  it('maps names to their own colour token', () => {
    expect(statusMeta('late').token).toBe('late');
    expect(statusMeta('graded').label).toBe('Graded');
  });
  it('falls back to missing for unknown values', () => {
    expect(statusMeta('wat').label).toBe('Missing');
    expect(statusMeta(null).token).toBe('missing');
    expect(isMyStatus('draft')).toBe(true);
    expect(isMyStatus('nope')).toBe(false);
  });
  it('uses distinct icons so meaning is not colour-only', () => {
    const icons = new Set(MY_STATUSES.map((s) => statusMeta(s).icon));
    expect(icons.size).toBe(MY_STATUSES.length);
  });
});
