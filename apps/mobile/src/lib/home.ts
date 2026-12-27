/** Pure helpers of the home screens (week strip, summary sentence, ages). Unit-tested. */

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export type WeekDay = { key: string; date: Date; label: string; day: number; isToday: boolean; isPast: boolean };

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayKeyOf = (iso: string | Date): string => keyOf(typeof iso === 'string' ? new Date(iso) : iso);

/** The seven days (Monday to Sunday) of the week that contains `now`, in local time. */
export function weekDays(now: number = Date.now()): WeekDay[] {
  const today = startOfDay(new Date(now));
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return { key: keyOf(date), date, label: date.toLocaleDateString('en-US', { weekday: 'short' }), day: date.getDate(), isToday: date.getTime() === today.getTime(), isPast: date.getTime() < today.getTime() };
  });
}

/** Number of items per local day key. Items without a date are ignored. */
export function countByDay<T>(items: readonly T[], at: (t: T) => string | null | undefined): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    const iso = at(it);
    if (!iso) continue;
    const k = dayKeyOf(iso);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/** Whole days (or hours when under a day) since `iso`: "2d", "5h", "just now". */
export function ageShort(iso: string, now: number = Date.now()): string {
  const ms = Math.max(0, now - new Date(iso).getTime());
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return 'under 1h';
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "3 submissions to grade · 2 open doubts", or null when nothing is waiting. */
export function profSummary(c: { toGrade: number; doubts: number; regrades: number; flags: number }): string | null {
  const parts = [c.toGrade > 0 ? pl(c.toGrade, 'submission to grade', 'submissions to grade') : null, c.doubts > 0 ? pl(c.doubts, 'open doubt', 'open doubts') : null, c.regrades > 0 ? pl(c.regrades, 'regrade request', 'regrade requests') : null, c.flags > 0 ? pl(c.flags, 'integrity case to review', 'integrity cases to review') : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** Mean of submitted/enrolled over published assignments of a course, 0..1, or null without data. */
export function submissionRate(rows: readonly { submitted_count?: number | null; student_count?: number | null }[]): number | null {
  const ok = rows.filter((r) => (r.student_count ?? 0) > 0);
  if (ok.length === 0) return null;
  return ok.reduce((s, r) => s + Math.min(1, (r.submitted_count ?? 0) / r.student_count!), 0) / ok.length;
}
