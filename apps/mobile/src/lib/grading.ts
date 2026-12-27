/** Pure grading maths shared by the student and professor screens (unit-tested). */

export type RubricItem = { id: string; label: string; points: number };
export type RubricScore = { id: string; points: number; comment?: string };
export type LatePolicy = { allow_late: boolean; penalty_per_day: number; cutoff_at: string | null };

export const DEFAULT_LATE_POLICY: LatePolicy = { allow_late: false, penalty_per_day: 0, cutoff_at: null };
const DAY = 86_400_000;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Clamp a number into [0, max]; NaN becomes 0. */
export function clampScore(v: number, max: number): number {
  if (!Number.isFinite(v)) return 0;
  return round2(Math.min(Math.max(v, 0), Math.max(max, 0)));
}

/** Parse a score typed in a text box. Accepts "18", "18.5", "18,5"; returns null for empty / invalid input. */
export function parseScoreInput(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (t === '' || !/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function rubricMax(rubric: RubricItem[] | null | undefined): number {
  return round2((rubric ?? []).reduce((s, r) => s + (Number(r.points) || 0), 0));
}

/** Sum of rubric scores, each clamped to its item's maximum; unknown ids are ignored. */
export function rubricTotal(rubric: RubricItem[] | null | undefined, scores: RubricScore[] | Record<string, number> | null | undefined): number {
  const list: RubricScore[] = Array.isArray(scores) ? scores : Object.entries(scores ?? {}).map(([id, points]) => ({ id, points: Number(points) }));
  let total = 0;
  for (const item of rubric ?? []) {
    const hit = list.find((s) => s.id === item.id);
    if (hit) total += clampScore(Number(hit.points), item.points);
  }
  return round2(total);
}

/** Normalise `rubric_scores` jsonb (array of {id,points,comment} or {id: points}) into an array. */
export function normalizeRubricScores(raw: unknown): RubricScore[] {
  if (Array.isArray(raw)) {
    return raw.filter((x) => x && typeof x === 'object' && typeof (x as RubricScore).id === 'string').map((x) => ({ id: (x as RubricScore).id, points: Number((x as RubricScore).points) || 0, comment: (x as RubricScore).comment }));
  }
  if (raw && typeof raw === 'object') return Object.entries(raw as Record<string, unknown>).map(([id, p]) => ({ id, points: Number(p) || 0 }));
  return [];
}

/** 0..1 or null when points is 0/unknown. */
export function scoreFraction(score: number | null | undefined, points: number | null | undefined): number | null {
  if (score == null || !points || points <= 0) return null;
  return Math.min(1, Math.max(0, score / points));
}

export type LatePreview = { late: boolean; days: number; pct: number; blocked: boolean };

/** Whole days late (rounded up): 1 minute late = 1 day. 0 when on time or no deadline. */
export function lateDays(dueAt: string | null | undefined, at: Date | number | string): number {
  if (!dueAt) return 0;
  const diff = new Date(at).getTime() - new Date(dueAt).getTime();
  return diff > 0 ? Math.ceil(diff / DAY) : 0;
}

/** What would happen if the student submitted at `at`: late flag, whole days late, penalty percent, and whether it is past the cutoff. */
export function latePreview(policy: LatePolicy | null | undefined, dueAt: string | null | undefined, at: Date | number | string = Date.now()): LatePreview {
  const p = policy ?? DEFAULT_LATE_POLICY;
  const days = lateDays(dueAt, at);
  if (days === 0) return { late: false, days: 0, pct: 0, blocked: false };
  const t = new Date(at).getTime();
  const cutoff = p.cutoff_at ? new Date(p.cutoff_at).getTime() : null;
  const blocked = !p.allow_late || (cutoff != null && t > cutoff);
  const pct = Math.min(100, Math.max(0, round2(days * (Number(p.penalty_per_day) || 0))));
  return { late: true, days, pct, blocked };
}

export function applyPenalty(score: number, pct: number): number {
  return round2(score * (1 - Math.min(100, Math.max(0, pct)) / 100));
}

/** One-line description of a late policy for students ("No late submissions", "Late allowed: -10% per day until 5 Jan"). */
export function latePolicyText(policy: LatePolicy | null | undefined, formatDate: (iso: string) => string = (s) => s): string {
  const p = policy ?? DEFAULT_LATE_POLICY;
  if (!p.allow_late) return 'No late submissions after the deadline.';
  const pen = p.penalty_per_day > 0 ? `-${p.penalty_per_day}% per day` : 'no penalty';
  return p.cutoff_at ? `Late allowed (${pen}) until ${formatDate(p.cutoff_at)}.` : `Late allowed (${pen}).`;
}

/** Submissions needing a grade: submitted and not yet graded. */
export function needsGrading(submitted: number | null | undefined, graded: number | null | undefined): number {
  return Math.max(0, (submitted ?? 0) - (graded ?? 0));
}
