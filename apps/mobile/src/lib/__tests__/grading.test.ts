import { applyPenalty, clampScore, lateDays, latePolicyText, latePreview, needsGrading, normalizeRubricScores, parseScoreInput, rubricMax, rubricTotal, scoreFraction } from '@/lib/grading';

const rubric = [
  { id: 'a', label: 'Correctness', points: 10 },
  { id: 'b', label: 'Style', points: 5 },
];

describe('grading', () => {
  test('clampScore bounds and NaN', () => {
    expect(clampScore(12, 10)).toBe(10);
    expect(clampScore(-3, 10)).toBe(0);
    expect(clampScore(NaN, 10)).toBe(0);
    expect(clampScore(7.456, 10)).toBe(7.46);
  });
  test('parseScoreInput', () => {
    expect(parseScoreInput('18')).toBe(18);
    expect(parseScoreInput(' 18,5 ')).toBe(18.5);
    expect(parseScoreInput('')).toBeNull();
    expect(parseScoreInput('abc')).toBeNull();
    expect(parseScoreInput('-2')).toBeNull();
  });
  test('rubric totals clamp per item and ignore unknown ids', () => {
    expect(rubricMax(rubric)).toBe(15);
    expect(rubricTotal(rubric, [{ id: 'a', points: 12 }, { id: 'b', points: 3 }, { id: 'zzz', points: 9 }])).toBe(13);
    expect(rubricTotal(rubric, { a: 4, b: 5 })).toBe(9);
    expect(rubricTotal(rubric, null)).toBe(0);
  });
  test('normalizeRubricScores accepts arrays and maps', () => {
    expect(normalizeRubricScores([{ id: 'a', points: '3' }])).toEqual([{ id: 'a', points: 3, comment: undefined }]);
    expect(normalizeRubricScores({ a: 2 })).toEqual([{ id: 'a', points: 2 }]);
    expect(normalizeRubricScores(null)).toEqual([]);
  });
  test('scoreFraction', () => {
    expect(scoreFraction(15, 20)).toBe(0.75);
    expect(scoreFraction(null, 20)).toBeNull();
    expect(scoreFraction(5, 0)).toBeNull();
    expect(scoreFraction(30, 20)).toBe(1);
  });
});

describe('late policy preview', () => {
  const due = '2026-01-10T10:00:00.000Z';
  const policy = { allow_late: true, penalty_per_day: 10, cutoff_at: '2026-01-13T10:00:00.000Z' };
  test('on time', () => {
    expect(latePreview(policy, due, '2026-01-10T09:59:00.000Z')).toEqual({ late: false, days: 0, pct: 0, blocked: false });
  });
  test('one minute late counts as a day', () => {
    expect(lateDays(due, '2026-01-10T10:01:00.000Z')).toBe(1);
    expect(latePreview(policy, due, '2026-01-10T10:01:00.000Z')).toEqual({ late: true, days: 1, pct: 10, blocked: false });
  });
  test('two and a bit days', () => {
    expect(latePreview(policy, due, '2026-01-12T12:00:00.000Z')).toMatchObject({ days: 3, pct: 30, blocked: false });
  });
  test('past the cutoff is blocked', () => {
    expect(latePreview(policy, due, '2026-01-14T00:00:00.000Z').blocked).toBe(true);
  });
  test('no late allowed blocks', () => {
    expect(latePreview({ allow_late: false, penalty_per_day: 0, cutoff_at: null }, due, '2026-01-10T11:00:00.000Z').blocked).toBe(true);
  });
  test('penalty caps at 100', () => {
    expect(latePreview({ allow_late: true, penalty_per_day: 60, cutoff_at: null }, due, '2026-01-12T00:00:00.000Z').pct).toBe(100);
  });
  test('applyPenalty', () => {
    expect(applyPenalty(80, 25)).toBe(60);
    expect(applyPenalty(80, 200)).toBe(0);
  });
  test('latePolicyText', () => {
    expect(latePolicyText({ allow_late: false, penalty_per_day: 0, cutoff_at: null })).toMatch(/No late/);
    expect(latePolicyText({ allow_late: true, penalty_per_day: 5, cutoff_at: null })).toBe('Late allowed (-5% per day).');
    expect(latePolicyText({ allow_late: true, penalty_per_day: 0, cutoff_at: 'X' }, () => 'Mon')).toBe('Late allowed (no penalty) until Mon.');
  });
  test('needsGrading', () => {
    expect(needsGrading(10, 4)).toBe(6);
    expect(needsGrading(2, 5)).toBe(0);
    expect(needsGrading(null, null)).toBe(0);
  });
});
