/** Grouping helpers for agenda and due lists (pure, unit-tested). */

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export type AgendaItem = { course_id: string; course_code: string; kind: 'assignment_due' | 'schedule'; ref_id: string; title: string; at: string; ends_at: string | null };

/** `YYYY-MM-DD` in local time. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export type DayGroup<T> = { key: string; date: Date; items: T[] };

/** Group by local calendar day, days ascending, items ascending by time. */
export function groupByDay<T>(items: T[], at: (t: T) => string | null | undefined): DayGroup<T>[] {
  const map = new Map<string, DayGroup<T>>();
  for (const it of items) {
    const iso = at(it);
    if (!iso) continue;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    const key = dayKey(d);
    const g = map.get(key) ?? { key, date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), items: [] };
    g.items.push(it);
    map.set(key, g);
  }
  const groups = [...map.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const g of groups) g.items.sort((x, y) => new Date(at(x)!).getTime() - new Date(at(y)!).getTime());
  return groups;
}

export type DueBucket = 'overdue' | 'today' | 'week' | 'later' | 'none';
export const DUE_BUCKET_LABEL: Record<DueBucket, string> = { overdue: 'Overdue', today: 'Today', week: 'This week', later: 'Later', none: 'No deadline' };
const ORDER: DueBucket[] = ['overdue', 'today', 'week', 'later', 'none'];

export function dueBucket(iso: string | null | undefined, now: number = Date.now()): DueBucket {
  if (!iso) return 'none';
  const t = new Date(iso).getTime();
  if (t < now) return 'overdue';
  const today = startOfDay(new Date(now));
  if (t < today + DAY) return 'today';
  if (t < today + 7 * DAY) return 'week';
  return 'later';
}

export function groupDue<T>(items: T[], due: (t: T) => string | null | undefined, now: number = Date.now()): { bucket: DueBucket; label: string; items: T[] }[] {
  const out = new Map<DueBucket, T[]>();
  for (const it of items) {
    const b = dueBucket(due(it), now);
    out.set(b, [...(out.get(b) ?? []), it]);
  }
  return ORDER.filter((b) => out.has(b)).map((b) => {
    const list = out.get(b)!;
    list.sort((x, y) => (new Date(due(x) ?? 8.64e15).getTime()) - new Date(due(y) ?? 8.64e15).getTime());
    return { bucket: b, label: DUE_BUCKET_LABEL[b], items: list };
  });
}

/** Statuses that still need work from the student. */
export const OPEN_STATUSES = new Set(['missing', 'draft', 'returned']);

/** Stable course colour: the course's own colour, else derived from its code. */
export function courseColor(color: string | null | undefined, code: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) return color;
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
  return COURSE_COLORS[h % COURSE_COLORS.length];
}

export const COURSE_COLORS = ['#3f3d8f', '#0f766e', '#2f6b3f', '#b45309', '#be1e4d', '#334155', '#1d5fd1', '#7a3fd0'] as const;
