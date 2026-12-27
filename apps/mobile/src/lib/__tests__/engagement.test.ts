import { parseWeeklyRecap, ringSpecs, streakMessage, unit } from '@/lib/engagement';

describe('parseWeeklyRecap', () => {
  it('reads the documented keys', () => {
    const r = parseWeeklyRecap({ week_start: '2026-03-02', submitted: 3, on_time: 2, graded: 1, avg_score_pct: 86.4, streak_current: 1, streak_best: 4, due_next_week: 2, doubts_answered: 0 });
    expect(r.empty).toBe(false);
    expect(r.stats.find((s) => s.key === 'submitted')?.value).toBe('3');
    expect(r.stats.find((s) => s.key === 'avg_score_pct')?.value).toBe('86%');
    expect(r.stats.find((s) => s.key === 'streak_current')?.value).toBe('1 day');
    expect(r.weekStart).toBe('2026-03-02');
  });
  it('is empty for unknown or invalid shapes', () => {
    expect(parseWeeklyRecap(null).empty).toBe(true);
    expect(parseWeeklyRecap([1, 2]).empty).toBe(true);
    expect(parseWeeklyRecap({ unrelated: 1 }).empty).toBe(true);
  });
});

describe('streak and rings', () => {
  it('words the streak', () => {
    expect(streakMessage(0, 0)).toContain('start a streak');
    expect(streakMessage(0, 5)).toContain('best run was 5 days');
    expect(streakMessage(3, 7)).toBe('3 days in a row. Your best is 7.');
    expect(streakMessage(7, 7)).toContain('your best yet');
  });
  it('clamps units', () => {
    expect(unit(1.4)).toBe(1);
    expect(unit(null)).toBe(0);
    expect(unit(86, 100)).toBeCloseTo(0.86);
  });
  it('builds three rings', () => {
    const r = ringSpecs({ on_time_rate: 0.9, avg_score_pct: 72, progress: null });
    expect(r.map((x) => x.display)).toEqual(['90%', '72%', '-']);
  });
});
