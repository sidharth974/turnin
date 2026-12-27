import type { StatusKey } from '@/theme/tokens';

/** Student-facing display status (`my_status` in the views). */
export type MyStatus = 'missing' | 'draft' | 'submitted' | 'late' | 'graded' | 'returned' | 'excused';
export const MY_STATUSES: readonly MyStatus[] = ['missing', 'draft', 'submitted', 'late', 'graded', 'returned', 'excused'] as const;

export type StatusIcon = 'circle-alert' | 'pencil' | 'check' | 'clock' | 'badge-check' | 'undo' | 'minus-circle';
export type StatusMeta = { label: string; token: StatusKey; icon: StatusIcon; hint: string };

const META: Record<MyStatus, StatusMeta> = {
  missing: { label: 'Missing', token: 'missing', icon: 'circle-alert', hint: 'Not submitted yet' },
  draft: { label: 'Draft', token: 'draft', icon: 'pencil', hint: 'Started, not submitted' },
  submitted: { label: 'Submitted', token: 'submitted', icon: 'check', hint: 'Turned in on time' },
  late: { label: 'Late', token: 'late', icon: 'clock', hint: 'Turned in after the deadline' },
  graded: { label: 'Graded', token: 'graded', icon: 'badge-check', hint: 'Marked by your professor' },
  returned: { label: 'Returned', token: 'returned', icon: 'undo', hint: 'Sent back for rework' },
  excused: { label: 'Excused', token: 'excused', icon: 'minus-circle', hint: 'You do not need to submit' },
};

export const isMyStatus = (v: unknown): v is MyStatus => typeof v === 'string' && v in META;

/** Unknown values fall back to `missing` so the UI never shows a blank pill. */
export function statusMeta(status: string | null | undefined): StatusMeta {
  return isMyStatus(status) ? META[status] : META.missing;
}

/** Sort order for "needs attention first" lists. */
export const STATUS_PRIORITY: Record<MyStatus, number> = { returned: 0, missing: 1, draft: 2, late: 3, submitted: 4, graded: 5, excused: 6 };
