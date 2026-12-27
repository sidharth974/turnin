import { canUnsubmit, editState, effectiveCutoff, shortHash } from '@/lib/submission-rules';

const due = '2026-01-10T10:00:00.000Z';
const t = (s: string) => new Date(s).getTime();
const base = { status: 'published', due_at: due, late_policy: { allow_late: false, penalty_per_day: 0, cutoff_at: null }, allow_resubmit: true };

describe('submission rules', () => {
  test('cutoff is the deadline without late policy', () => expect(effectiveCutoff(base, null)).toBe(t(due)));
  test('late allowed with cutoff', () => {
    const a = { ...base, late_policy: { allow_late: true, penalty_per_day: 5, cutoff_at: '2026-01-12T10:00:00.000Z' } };
    expect(effectiveCutoff(a, null)).toBe(t('2026-01-12T10:00:00.000Z'));
  });
  test('late allowed without cutoff is open ended', () => {
    expect(effectiveCutoff({ ...base, late_policy: { allow_late: true, penalty_per_day: 5, cutoff_at: null } }, null)).toBeNull();
  });
  test('returned work reopens past the deadline', () => {
    expect(effectiveCutoff(base, { status: 'returned', reopened_until: '2026-01-20T00:00:00.000Z' })).toBe(t('2026-01-20T00:00:00.000Z'));
  });
  test('edit states', () => {
    expect(editState(base, null, t('2026-01-09T00:00:00.000Z'))).toBe('editable');
    expect(editState(base, null, t('2026-01-11T00:00:00.000Z'))).toBe('closed');
    expect(editState(base, { status: 'submitted' }, t('2026-01-09T00:00:00.000Z'))).toBe('submitted');
    expect(editState(base, { status: 'graded' }, t('2026-01-09T00:00:00.000Z'))).toBe('graded');
    expect(editState({ ...base, status: 'closed' }, null)).toBe('closed');
    expect(editState({ ...base, status: 'draft' }, null)).toBe('not_open');
    expect(editState(base, { status: 'draft', excused: true })).toBe('excused');
  });
  test('unsubmit rules', () => {
    expect(canUnsubmit(base, { status: 'submitted' }, t('2026-01-09T00:00:00.000Z'))).toBe(true);
    expect(canUnsubmit(base, { status: 'submitted' }, t('2026-01-11T00:00:00.000Z'))).toBe(false);
    expect(canUnsubmit({ ...base, allow_resubmit: false }, { status: 'submitted' }, t('2026-01-09T00:00:00.000Z'))).toBe(false);
    expect(canUnsubmit(base, { status: 'draft' })).toBe(false);
  });
  test('shortHash', () => {
    expect(shortHash('abc')).toBe('abc');
    expect(shortHash('0123456789abcdefghijklmnop')).toBe('0123456789...klmnop');
    expect(shortHash(null)).toBe('');
  });
});
