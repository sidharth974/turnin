/** Pure regrade helpers (window state, validation). */
import { shortDuration } from '@/lib/format';

export const REGRADE_REASON_MIN = 20;
export const REGRADE_REASON_MAX = 2000;
export const REGRADE_RESPONSE_MIN = 10;

export type RegradeStatus = 'open' | 'accepted' | 'rejected' | 'withdrawn';
export const REGRADE_STATUS_LABEL: Record<RegradeStatus, string> = { open: 'Open', accepted: 'Accepted', rejected: 'Rejected', withdrawn: 'Withdrawn' };

export type WindowState = {
  /** `none` when no deadline is known. */
  state: 'none' | 'open' | 'closing' | 'closed';
  label: string;
  /** Milliseconds left (0 when closed). */
  msLeft: number;
};

const DAY = 86_400_000;
const MIN = 60_000;

/** `closing` = within 48 h. "Window closes in 3d", "Window closes in 5h", "Window closed 2d ago". */
export function windowState(endsAt: string | null | undefined, now: number = Date.now()): WindowState {
  if (!endsAt) return { state: 'none', label: '', msLeft: 0 };
  const end = new Date(endsAt).getTime();
  if (Number.isNaN(end)) return { state: 'none', label: '', msLeft: 0 };
  const diff = end - now;
  if (diff <= 0) {
    return { state: 'closed', label: Math.abs(diff) < MIN ? 'Window just closed' : `Window closed ${shortDuration(diff)} ago`, msLeft: 0 };
  }
  return { state: diff <= 2 * DAY ? 'closing' : 'open', label: `Window closes in ${shortDuration(diff)}`, msLeft: diff };
}

/** End of the regrade window computed from the grade publication time + the course's window length. */
export function windowEnd(gradePublishedAt: string | null | undefined, windowDays: number | null | undefined): string | null {
  if (!gradePublishedAt || windowDays == null) return null;
  const t = new Date(gradePublishedAt).getTime();
  if (Number.isNaN(t)) return null;
  return new Date(t + windowDays * DAY).toISOString();
}

export function validateRegradeReason(reason: string): string | null {
  const r = reason.trim();
  if (r.length < REGRADE_REASON_MIN) return `Explain what you think was marked wrongly (at least ${REGRADE_REASON_MIN} characters).`;
  if (r.length > REGRADE_REASON_MAX) return 'That is too long. Keep it focused on the specific parts you want reviewed.';
  return null;
}

export type DecisionInput = { decision: 'accept' | 'reject'; response: string; newScore: string; maxScore: number | null };
export type DecisionCheck = { response?: string; newScore?: string; score: number | null };

/** Professor decision validation: a written response is always required; accepting needs a score within 0..max. */
export function validateDecision(i: DecisionInput): DecisionCheck {
  const out: DecisionCheck = { score: null };
  if (i.response.trim().length < REGRADE_RESPONSE_MIN) out.response = `Write a response for the student (at least ${REGRADE_RESPONSE_MIN} characters).`;
  if (i.decision === 'accept') {
    const n = Number(i.newScore.replace(',', '.'));
    if (i.newScore.trim() === '' || !Number.isFinite(n)) out.newScore = 'Enter the new score.';
    else if (n < 0 || (i.maxScore != null && n > i.maxScore)) out.newScore = i.maxScore != null ? `The score must be between 0 and ${i.maxScore}.` : 'The score cannot be negative.';
    else out.score = n;
  }
  return out;
}

/** Outcome sentence for a request row: "Score changed 14 to 16", "Score kept at 14", "Waiting for a decision". */
export function regradeOutcome(r: { status: RegradeStatus; old_score: number | null; new_score: number | null }): string {
  const fmt = (n: number) => String(Math.round(n * 100) / 100);
  if (r.status === 'open') return 'Waiting for a decision';
  if (r.status === 'withdrawn') return 'Withdrawn by the student';
  if (r.status === 'accepted') {
    if (r.old_score != null && r.new_score != null) return r.old_score === r.new_score ? `Accepted, score kept at ${fmt(r.new_score)}` : `Score changed ${fmt(r.old_score)} to ${fmt(r.new_score)}`;
    return 'Accepted';
  }
  return r.old_score != null ? `Score kept at ${fmt(r.old_score)}` : 'Rejected';
}

export type RubricLine = { id: string; label: string; max: number; got: number | null };

/**
 * Join an assignment rubric (`[{id,label,points}]`) with a submission's `rubric_scores`. The scores jsonb is accepted as
 * a map `{ [rubricId]: number }` or an array of `{ id | rubric_id, points | score }`. Missing scores give `got: null`.
 */
export function rubricBreakdown(rubric: { id: string; label: string; points: number }[] | null | undefined, scores: unknown): RubricLine[] {
  if (!rubric || rubric.length === 0) return [];
  const byId = new Map<string, number>();
  if (Array.isArray(scores)) {
    for (const s of scores as Record<string, unknown>[]) {
      const id = s?.id ?? s?.rubric_id;
      const v = s?.points ?? s?.score;
      if (typeof id === 'string' && typeof v === 'number') byId.set(id, v);
    }
  } else if (scores && typeof scores === 'object') {
    for (const [k, v] of Object.entries(scores as Record<string, unknown>)) {
      const n = typeof v === 'number' ? v : typeof v === 'object' && v && typeof (v as { points?: unknown }).points === 'number' ? (v as { points: number }).points : null;
      if (n !== null) byId.set(k, n);
    }
  }
  return rubric.map((r) => ({ id: r.id, label: r.label, max: r.points, got: byId.has(r.id) ? (byId.get(r.id) as number) : null }));
}
