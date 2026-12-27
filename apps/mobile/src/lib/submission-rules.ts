/** Client-side hints that mirror the server's submission rules (the server stays authoritative). */
import type { LatePolicy } from '@/lib/grading';

export type RuleAssignment = { status: string; due_at: string | null; late_policy: LatePolicy | null; allow_resubmit: boolean };
export type RuleSubmission = { status: string; reopened_until?: string | null; excused?: boolean } | null;

/** Last moment a student may still change/submit work (null = no limit). */
export function effectiveCutoff(a: RuleAssignment, s: RuleSubmission): number | null {
  const reopened = s?.reopened_until ? new Date(s.reopened_until).getTime() : null;
  let base: number | null = null;
  if (a.due_at) {
    const due = new Date(a.due_at).getTime();
    if (a.late_policy?.allow_late) base = a.late_policy.cutoff_at ? new Date(a.late_policy.cutoff_at).getTime() : null;
    else base = due;
    if (a.late_policy?.allow_late && !a.late_policy.cutoff_at) base = null;
  }
  if (reopened != null && (base == null ? false : reopened > base)) return reopened;
  return base;
}

export type EditState = 'editable' | 'submitted' | 'graded' | 'closed' | 'excused' | 'not_open';

/** What the student can do right now. */
export function editState(a: RuleAssignment, s: RuleSubmission, now: number = Date.now()): EditState {
  if (s?.excused) return 'excused';
  if (a.status === 'closed') return 'closed';
  if (a.status !== 'published') return 'not_open';
  if (s?.status === 'graded') return 'graded';
  const cutoff = effectiveCutoff(a, s);
  if (s?.status === 'submitted') return 'submitted';
  if (cutoff != null && now > cutoff) return 'closed';
  return 'editable';
}

/** Can the student unsubmit (before cutoff, resubmission on, not graded)? */
export function canUnsubmit(a: RuleAssignment, s: RuleSubmission, now: number = Date.now()): boolean {
  if (!s || s.status !== 'submitted' || !a.allow_resubmit || a.status !== 'published') return false;
  const cutoff = effectiveCutoff(a, s);
  return cutoff == null || now <= cutoff;
}

/** Short hash for display: first 10 + last 6 characters. */
export function shortHash(h: string | null | undefined): string {
  if (!h) return '';
  return h.length <= 18 ? h : `${h.slice(0, 10)}...${h.slice(-6)}`;
}
