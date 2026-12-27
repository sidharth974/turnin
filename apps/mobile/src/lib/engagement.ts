/** Pure engagement helpers: weekly recap parsing and streak/ring wording. */

export type RecapStat = { key: string; label: string; value: string; hint?: string };
export type WeeklyRecap = { weekStart: string | null; weekEnd: string | null; stats: RecapStat[]; highlights: string[]; empty: boolean };

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

type Def = { label: string; aliases: string[]; kind: 'count' | 'pct' | 'days'; hint?: string };
const DEFS: Def[] = [
  { label: 'Submitted', aliases: ['submitted', 'submitted_count', 'submissions'], kind: 'count', hint: 'Assignments turned in this week' },
  { label: 'On time', aliases: ['on_time', 'on_time_count'], kind: 'count', hint: 'Turned in before the deadline' },
  { label: 'Late', aliases: ['late', 'late_count'], kind: 'count' },
  { label: 'Graded', aliases: ['graded', 'graded_count'], kind: 'count', hint: 'Grades published to you' },
  { label: 'Average score', aliases: ['avg_score_pct', 'average_score_pct', 'avg_score'], kind: 'pct' },
  { label: 'On-time rate', aliases: ['on_time_rate'], kind: 'pct' },
  { label: 'Streak', aliases: ['streak_current', 'streak'], kind: 'days', hint: 'Days in a row with on-time work' },
  { label: 'Best streak', aliases: ['streak_best'], kind: 'days' },
  { label: 'Doubts asked', aliases: ['doubts_asked', 'doubts'], kind: 'count' },
  { label: 'Doubts answered', aliases: ['doubts_answered', 'doubts_resolved'], kind: 'count' },
  { label: 'Helpful replies', aliases: ['helpful_received', 'helpful', 'helpful_count'], kind: 'count', hint: 'Classmates found your replies useful' },
  { label: 'Due next week', aliases: ['due_next_week', 'due_this_week', 'upcoming'], kind: 'count' },
];

function formatPct(v: number): string {
  // Accept both 0..1 and 0..100 fractions.
  const p = v <= 1 && v >= 0 ? v * 100 : v;
  return `${Math.round(p)}%`;
}

/**
 * `weekly_recap()` returns jsonb whose exact keys are not fixed by the contract, so this reads a set of well-known keys
 * (and aliases) defensively and ignores everything else. Unknown shapes produce `empty: true` rather than throwing.
 */
export function parseWeeklyRecap(raw: unknown): WeeklyRecap {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const stats: RecapStat[] = [];
  for (const d of DEFS) {
    const key = d.aliases.find((a) => num(o[a]) !== null);
    if (!key) continue;
    const v = num(o[key]) as number;
    stats.push({ key: d.aliases[0], label: d.label, value: d.kind === 'pct' ? formatPct(v) : d.kind === 'days' ? `${v} ${v === 1 ? 'day' : 'days'}` : String(v), hint: d.hint });
  }
  const highlights = Array.isArray(o.highlights) ? (o.highlights as unknown[]).filter((h): h is string => typeof h === 'string' && h.length > 0).slice(0, 6) : [];
  return { weekStart: str(o.week_start) ?? str(o.from), weekEnd: str(o.week_end) ?? str(o.to), stats, highlights, empty: stats.length === 0 && highlights.length === 0 };
}

/** Encouraging, honest one-liner for the streak card. */
export function streakMessage(current: number, best: number): string {
  if (current <= 0) return best > 0 ? `Your best run was ${best} ${best === 1 ? 'day' : 'days'}. Turn something in on time to start a new one.` : 'Turn in an assignment on time to start a streak.';
  if (current === 1) return 'One on-time submission. Keep it going.';
  if (best > current) return `${current} days in a row. Your best is ${best}.`;
  return `${current} days in a row, your best yet.`;
}

export type RingSpec = { key: 'on_time' | 'score' | 'progress'; label: string; value: number; display: string };

/** Clamp to 0..1 treating nullish / non-finite as 0. Accepts 0..100 inputs when `max` is 100. */
export const unit = (v: number | null | undefined, max = 1): number => (v == null || !Number.isFinite(v) || max <= 0 ? 0 : Math.max(0, Math.min(1, v / max)));

/** The three rings: on-time rate (0..1), average score (0..100), course progress (0..1). */
export function ringSpecs(s: { on_time_rate: number | null; avg_score_pct: number | null; progress: number | null }): RingSpec[] {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const a = unit(s.on_time_rate);
  const b = unit(s.avg_score_pct, 100);
  const c = unit(s.progress);
  return [
    { key: 'on_time', label: 'On time', value: a, display: s.on_time_rate == null ? '-' : pct(a) },
    { key: 'score', label: 'Avg score', value: b, display: s.avg_score_pct == null ? '-' : pct(b) },
    { key: 'progress', label: 'Progress', value: c, display: s.progress == null ? '-' : pct(c) },
  ];
}
