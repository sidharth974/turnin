import { classifyChange, PASTE_THRESHOLD } from '@/lib/telemetry';

describe('classifyChange', () => {
  test('typing is accepted and counted', () => {
    expect(classifyChange('ab', 'abc')).toEqual({ accepted: 'abc', typed: 1, blocked: 0 });
  });
  test('deleting counts nothing', () => {
    expect(classifyChange('abc', 'ab')).toEqual({ accepted: 'ab', typed: 0, blocked: 0 });
  });
  test('a large insertion is blocked', () => {
    const big = 'x'.repeat(PASTE_THRESHOLD + 5);
    expect(classifyChange('hi', `hi${big}`)).toEqual({ accepted: 'hi', typed: 0, blocked: PASTE_THRESHOLD + 5 });
  });
  test('boundary is still typing', () => {
    expect(classifyChange('', 'x'.repeat(PASTE_THRESHOLD)).blocked).toBe(0);
  });
});
