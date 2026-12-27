import { activeFilterCount, DEFAULT_FILTERS, filterSubmissions, isFlagged, unpublishedCount, type ReviewItem } from '@/lib/review';

const mk = (o: Partial<ReviewItem>): ReviewItem => ({ status: 'submitted', grade_published_at: null, is_late: false, risk: 'low', similarity_max: null, student_name: 'A', roll_no: '1', submitted_at: '2026-01-01T00:00:00Z', ...o });
const rows = [
  mk({ student_name: 'Zed', roll_no: '10', submitted_at: '2026-01-03T00:00:00Z' }),
  mk({ student_name: 'Amy', roll_no: '2', status: 'graded', submitted_at: '2026-01-02T00:00:00Z', risk: 'high', similarity_max: 0.9 }),
  mk({ student_name: 'Bo', roll_no: '3', status: 'graded', grade_published_at: '2026-01-05T00:00:00Z', is_late: true }),
  mk({ student_name: 'Cy', roll_no: '4', status: 'returned' }),
];

describe('review filters', () => {
  test('default sorts newest first', () => expect(filterSubmissions(rows, DEFAULT_FILTERS)[0].student_name).toBe('Zed'));
  test('status filters', () => {
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, status: 'to_grade' }).map((r) => r.student_name)).toEqual(['Zed']);
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, status: 'unpublished' }).map((r) => r.student_name)).toEqual(['Amy']);
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, status: 'returned' })).toHaveLength(1);
  });
  test('late and flagged', () => {
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, lateOnly: true }).map((r) => r.student_name)).toEqual(['Bo']);
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, flaggedOnly: true }).map((r) => r.student_name)).toEqual(['Amy']);
    expect(isFlagged(mk({ similarity_max: 0.7 }))).toBe(true);
    expect(isFlagged(mk({ flags: { case_open: true } }))).toBe(true);
  });
  test('search by name or roll', () => {
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, search: 'am' })).toHaveLength(1);
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, search: '10' })[0].student_name).toBe('Zed');
  });
  test('sorts', () => {
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, sort: 'roll' }).map((r) => r.roll_no)).toEqual(['2', '3', '4', '10']);
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, sort: 'risk' })[0].student_name).toBe('Amy');
    expect(filterSubmissions(rows, { ...DEFAULT_FILTERS, sort: 'name' })[0].student_name).toBe('Amy');
  });
  test('counts', () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, lateOnly: true, sort: 'name' })).toBe(2);
    expect(unpublishedCount(rows)).toBe(1);
  });
});
