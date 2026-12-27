/** Pure doubt helpers (SLA phrasing, sorting, similar-title grouping, validation). No client imports: unit-tested. */
import { shortDuration } from '@/lib/format';

export type DoubtStatus = 'open' | 'answered' | 'resolved';
export type DoubtVisibility = 'private' | 'public';

export const DOUBT_TITLE_MIN = 6;
export const DOUBT_TITLE_MAX = 140;
export const DOUBT_BODY_MIN = 10;
export const DOUBT_BODY_MAX = 5000;
export const REPLY_MAX = 5000;

export const DOUBT_STATUS_LABEL: Record<DoubtStatus, string> = { open: 'Open', answered: 'Answered', resolved: 'Resolved' };

export type SlaInfo = {
  /** `none` = no SLA (closed or none set); `met` = answered before the due time; `ok` > 24 h; `soon` <= 24 h; `overdue`. */
  state: 'none' | 'met' | 'ok' | 'soon' | 'overdue';
  label: string;
  overdue: boolean;
};

const MIN = 60_000;
const DAY = 86_400_000;

/**
 * SLA wording for a doubt. Only open doubts count down; answered/resolved ones show whether the reply was in time.
 * "Reply due in 5h", "Reply overdue by 2d", "Reply due now", "Answered in time", "Answered late", "".
 */
export function slaInfo(d: { status: DoubtStatus; sla_due_at: string | null; answered_at?: string | null }, now: number = Date.now()): SlaInfo {
  if (!d.sla_due_at) return { state: 'none', label: '', overdue: false };
  const due = new Date(d.sla_due_at).getTime();
  if (Number.isNaN(due)) return { state: 'none', label: '', overdue: false };
  if (d.status !== 'open') {
    if (!d.answered_at) return { state: 'none', label: '', overdue: false };
    const late = new Date(d.answered_at).getTime() > due;
    return { state: 'met', label: late ? 'Answered after the target time' : 'Answered in time', overdue: false };
  }
  const diff = due - now;
  if (Math.abs(diff) < MIN) return { state: 'soon', label: 'Reply due now', overdue: false };
  if (diff < 0) return { state: 'overdue', label: `Reply overdue by ${shortDuration(diff)}`, overdue: true };
  return { state: diff <= DAY ? 'soon' : 'ok', label: `Reply due in ${shortDuration(diff)}`, overdue: false };
}

export type InboxDoubt = { status: DoubtStatus; sla_due_at: string | null; created_at: string };

/**
 * Professor inbox order: open first (overdue, then soonest SLA, then oldest), then answered, then resolved (newest first).
 * Returns a new array.
 */
export function sortInbox<T extends InboxDoubt>(list: readonly T[]): T[] {
  const rank: Record<DoubtStatus, number> = { open: 0, answered: 1, resolved: 2 };
  return [...list].sort((a, b) => {
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    if (a.status === 'open') {
      const sa = a.sla_due_at ? new Date(a.sla_due_at).getTime() : Infinity;
      const sb = b.sla_due_at ? new Date(b.sla_due_at).getTime() : Infinity;
      if (sa !== sb) return sa - sb;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

export type DoubtFilters = { status: DoubtStatus | 'all'; assignmentId: string | null; mine: boolean; unanswered: boolean; query: string };
export const DEFAULT_DOUBT_FILTERS: DoubtFilters = { status: 'all', assignmentId: null, mine: false, unanswered: false, query: '' };

/** Number of non-default filters (the search box is not counted: it is visible on screen). */
export function activeFilterCount(f: DoubtFilters): number {
  return (f.status !== 'all' ? 1 : 0) + (f.assignmentId ? 1 : 0) + (f.mine ? 1 : 0) + (f.unanswered ? 1 : 0);
}

type Filterable = { status: DoubtStatus; assignment_id: string | null; is_mine: boolean; title: string; body: string; question_ref?: string | null; reply_count: number };

/** Client-side filtering of an already loaded list (the server view returns everything the user may read). */
export function applyDoubtFilters<T extends Filterable>(list: readonly T[], f: DoubtFilters): T[] {
  const q = f.query.trim().toLowerCase();
  return list.filter((d) => {
    if (f.status !== 'all' && d.status !== f.status) return false;
    if (f.assignmentId && d.assignment_id !== f.assignmentId) return false;
    if (f.mine && !d.is_mine) return false;
    if (f.unanswered && !(d.status === 'open' && d.reply_count === 0)) return false;
    if (q && !`${d.title} ${d.body} ${d.question_ref ?? ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

/** Validation for the ask form. Returns field errors (empty object = valid). */
export function validateDoubt(input: { title: string; body: string; questionRef?: string }): { title?: string; body?: string; questionRef?: string } {
  const e: { title?: string; body?: string; questionRef?: string } = {};
  const t = input.title.trim();
  const b = input.body.trim();
  if (t.length < DOUBT_TITLE_MIN) e.title = `Give your doubt a title (at least ${DOUBT_TITLE_MIN} characters).`;
  else if (t.length > DOUBT_TITLE_MAX) e.title = `Keep the title under ${DOUBT_TITLE_MAX} characters.`;
  if (b.length < DOUBT_BODY_MIN) e.body = `Describe what you are stuck on (at least ${DOUBT_BODY_MIN} characters).`;
  else if (b.length > DOUBT_BODY_MAX) e.body = 'That is too long. Trim it down or attach a file.';
  if ((input.questionRef ?? '').trim().length > 60) e.questionRef = 'Keep the reference short, like "Q3" or "line 14".';
  return e;
}

const STOP = new Set(['the', 'a', 'an', 'is', 'are', 'was', 'were', 'to', 'of', 'in', 'on', 'for', 'and', 'or', 'how', 'what', 'why', 'does', 'do', 'did', 'i', 'my', 'me', 'can', 'it', 'this', 'that', 'with', 'be', 'not', 'q', 'question', 'doubt', 'help', 'about', 'when', 'which']);

/** Lowercased, de-stopworded, lightly stemmed tokens of a title. */
export function titleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w));
}

/** Jaccard similarity of two titles' token sets (0..1). */
export function titleSimilarity(a: string, b: string): number {
  const A = new Set(titleTokens(a));
  const B = new Set(titleTokens(b));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export type DoubtGroup<T> = { key: string; title: string; items: T[] };

/**
 * "Most asked": greedy grouping of doubts whose titles are similar (Jaccard >= threshold). Only groups with at least
 * `minSize` members are returned, largest first. Cheap (O(n * groups)); fine for a course inbox.
 */
export function groupSimilarDoubts<T extends { id: string; title: string; created_at: string }>(list: readonly T[], threshold = 0.5, minSize = 2): DoubtGroup<T>[] {
  const groups: { rep: string; items: T[] }[] = [];
  for (const d of list) {
    let placed = false;
    for (const g of groups) {
      if (titleSimilarity(g.rep, d.title) >= threshold) {
        g.items.push(d);
        placed = true;
        break;
      }
    }
    if (!placed) groups.push({ rep: d.title, items: [d] });
  }
  return groups
    .filter((g) => g.items.length >= minSize)
    .map((g) => ({ key: g.items[0].id, title: g.rep, items: g.items }))
    .sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title));
}

/** Text sent to `similar_doubts`: title plus the start of the body; null until it is long enough to be useful. */
export function similarQueryText(title: string, body: string): string | null {
  const t = `${title.trim()} ${body.trim().slice(0, 200)}`.trim();
  return titleTokens(t).length >= 2 && t.length >= 8 ? t : null;
}
