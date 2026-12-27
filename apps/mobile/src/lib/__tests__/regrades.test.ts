import { regradeOutcome, rubricBreakdown, validateDecision, validateRegradeReason, windowEnd, windowState } from '@/lib/regrades';

const NOW = new Date('2026-03-10T12:00:00Z').getTime();
const at = (ms: number) => new Date(NOW + ms).toISOString();
const H = 3_600_000;
const D = 24 * H;

describe('windowState', () => {
  it('is open far from the end, closing within 48h, closed after', () => {
    expect(windowState(at(5 * D), NOW)).toMatchObject({ state: 'open', label: 'Window closes in 5d' });
    expect(windowState(at(10 * H), NOW)).toMatchObject({ state: 'closing', label: 'Window closes in 10h' });
    expect(windowState(at(-2 * D), NOW)).toMatchObject({ state: 'closed', label: 'Window closed 2d ago', msLeft: 0 });
    expect(windowState(at(-10_000), NOW).label).toBe('Window just closed');
  });
  it('handles missing or invalid dates', () => {
    expect(windowState(null, NOW).state).toBe('none');
    expect(windowState('nonsense', NOW).state).toBe('none');
  });
});

describe('windowEnd', () => {
  it('adds the window days to the publication time', () => {
    expect(windowEnd('2026-03-01T00:00:00.000Z', 7)).toBe('2026-03-08T00:00:00.000Z');
    expect(windowEnd(null, 7)).toBeNull();
    expect(windowEnd('2026-03-01T00:00:00.000Z', null)).toBeNull();
  });
});

describe('validation', () => {
  it('needs a substantial reason', () => {
    expect(validateRegradeReason('too short')).not.toBeNull();
    expect(validateRegradeReason('Question 2 part b was marked wrong although my method is correct.')).toBeNull();
    expect(validateRegradeReason('x'.repeat(2001))).not.toBeNull();
  });
  it('requires a response always and a valid score when accepting', () => {
    expect(validateDecision({ decision: 'reject', response: '', newScore: '', maxScore: 20 }).response).toBeDefined();
    expect(validateDecision({ decision: 'reject', response: 'The mark stands because the rubric says so.', newScore: '', maxScore: 20 })).toEqual({ score: null });
    expect(validateDecision({ decision: 'accept', response: 'You are right about Q2.', newScore: '', maxScore: 20 }).newScore).toBeDefined();
    expect(validateDecision({ decision: 'accept', response: 'You are right about Q2.', newScore: '25', maxScore: 20 }).newScore).toBeDefined();
    expect(validateDecision({ decision: 'accept', response: 'You are right about Q2.', newScore: '17,5', maxScore: 20 })).toEqual({ score: 17.5 });
  });
});

describe('regradeOutcome', () => {
  it('describes each state', () => {
    expect(regradeOutcome({ status: 'open', old_score: 14, new_score: null })).toBe('Waiting for a decision');
    expect(regradeOutcome({ status: 'accepted', old_score: 14, new_score: 16 })).toBe('Score changed 14 to 16');
    expect(regradeOutcome({ status: 'accepted', old_score: 14, new_score: 14 })).toBe('Accepted, score kept at 14');
    expect(regradeOutcome({ status: 'rejected', old_score: 14, new_score: null })).toBe('Score kept at 14');
    expect(regradeOutcome({ status: 'withdrawn', old_score: 14, new_score: null })).toBe('Withdrawn by the student');
  });
});

describe('rubricBreakdown', () => {
  const rubric = [{ id: 'a', label: 'Correctness', points: 10 }, { id: 'b', label: 'Style', points: 5 }];
  it('reads a map', () => {
    expect(rubricBreakdown(rubric, { a: 8 })).toEqual([{ id: 'a', label: 'Correctness', max: 10, got: 8 }, { id: 'b', label: 'Style', max: 5, got: null }]);
  });
  it('reads arrays and nested points', () => {
    expect(rubricBreakdown(rubric, [{ id: 'a', points: 9 }, { rubric_id: 'b', score: 4 }]).map((l) => l.got)).toEqual([9, 4]);
    expect(rubricBreakdown(rubric, { a: { points: 7 } })[0].got).toBe(7);
  });
  it('is empty without a rubric', () => {
    expect(rubricBreakdown(null, {})).toEqual([]);
  });
});
