import { ageShort, countByDay, profSummary, submissionRate, weekDays } from '@/lib/home';

describe('home helpers', () => {
  it('builds Monday to Sunday around now', () => {
    const now = new Date(2026, 11, 27, 10).getTime(); // Sunday
    const w = weekDays(now);
    expect(w).toHaveLength(7);
    expect(w[0].label).toBe('Mon');
    expect(w[6].isToday).toBe(true);
    expect(w[0].day).toBe(21);
    expect(w.filter((d) => d.isPast)).toHaveLength(6);
  });
  it('counts per day', () => {
    const m = countByDay(['2026-12-22T10:00:00', '2026-12-22T15:00:00', null, '2026-12-23T01:00:00'], (x) => x);
    expect(m.get('2026-12-22')).toBe(2);
    expect(m.get('2026-12-23')).toBe(1);
  });
  it('formats ages', () => {
    const now = Date.parse('2026-12-27T12:00:00Z');
    expect(ageShort('2026-12-27T11:50:00Z', now)).toBe('under 1h');
    expect(ageShort('2026-12-27T07:00:00Z', now)).toBe('5h');
    expect(ageShort('2026-12-24T12:00:00Z', now)).toBe('3d');
  });
  it('summarises counts', () => {
    expect(profSummary({ toGrade: 3, doubts: 1, regrades: 0, flags: 0 })).toBe('3 submissions to grade · 1 open doubt');
    expect(profSummary({ toGrade: 0, doubts: 0, regrades: 0, flags: 0 })).toBeNull();
  });
  it('averages submission rate', () => {
    expect(submissionRate([])).toBeNull();
    expect(submissionRate([{ submitted_count: 5, student_count: 10 }, { submitted_count: 10, student_count: 10 }])).toBe(0.75);
  });
});
