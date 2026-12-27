/** Filtering and sorting for the professor's submissions list (pure, unit-tested). */

export type ReviewFilters = {
  status: 'all' | 'to_grade' | 'graded' | 'unpublished' | 'returned';
  lateOnly: boolean;
  flaggedOnly: boolean;
  search: string;
  sort: 'newest' | 'oldest' | 'name' | 'roll' | 'risk' | 'similarity';
};
export const DEFAULT_FILTERS: ReviewFilters = { status: 'all', lateOnly: false, flaggedOnly: false, search: '', sort: 'newest' };

export type ReviewItem = { status: string; grade_published_at: string | null; is_late: boolean; risk: 'low' | 'medium' | 'high'; similarity_max: number | null; student_name: string; roll_no: string | null; submitted_at: string | null; flags?: { case_open?: boolean } | null };

const RISK = { low: 0, medium: 1, high: 2 } as const;

export function isFlagged(s: Pick<ReviewItem, 'risk' | 'similarity_max' | 'flags'>): boolean {
  return s.risk !== 'low' || (s.similarity_max ?? 0) >= 0.6 || !!s.flags?.case_open;
}

export function activeFilterCount(f: ReviewFilters): number {
  return (f.status !== 'all' ? 1 : 0) + (f.lateOnly ? 1 : 0) + (f.flaggedOnly ? 1 : 0) + (f.sort !== 'newest' ? 1 : 0);
}

export function filterSubmissions<T extends ReviewItem>(rows: T[], f: ReviewFilters): T[] {
  const t = f.search.trim().toLowerCase();
  const out = rows.filter((s) => {
    if (f.status === 'to_grade' && s.status !== 'submitted') return false;
    if (f.status === 'graded' && s.status !== 'graded') return false;
    if (f.status === 'unpublished' && !(s.status === 'graded' && !s.grade_published_at)) return false;
    if (f.status === 'returned' && s.status !== 'returned') return false;
    if (f.lateOnly && !s.is_late) return false;
    if (f.flaggedOnly && !isFlagged(s)) return false;
    if (t && !`${s.student_name} ${s.roll_no ?? ''}`.toLowerCase().includes(t)) return false;
    return true;
  });
  const time = (s: ReviewItem) => (s.submitted_at ? new Date(s.submitted_at).getTime() : 0);
  const cmp: Record<ReviewFilters['sort'], (a: T, b: T) => number> = {
    newest: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    name: (a, b) => a.student_name.localeCompare(b.student_name),
    roll: (a, b) => (a.roll_no ?? '').localeCompare(b.roll_no ?? '', undefined, { numeric: true }),
    risk: (a, b) => RISK[b.risk] - RISK[a.risk] || (b.similarity_max ?? 0) - (a.similarity_max ?? 0),
    similarity: (a, b) => (b.similarity_max ?? 0) - (a.similarity_max ?? 0),
  };
  return out.sort(cmp[f.sort]);
}

/** Graded submissions whose grade students cannot see yet. */
export const unpublishedCount = (rows: Pick<ReviewItem, 'status' | 'grade_published_at'>[]) => rows.filter((s) => s.status === 'graded' && !s.grade_published_at).length;
