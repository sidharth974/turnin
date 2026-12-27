/** Pure notification helpers: day grouping, kind metadata, local push preferences. */
import { dayLabel } from '@/lib/format';

export type NotificationItem = { id: string; kind: string; title: string; body: string | null; ref: { type?: string; id?: string; course_id?: string } | null; read_at: string | null; created_at: string };

export type NotificationGroup<T> = { key: string; label: string; items: T[] };

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Group (already newest-first) notifications by local calendar day: "Today", "Yesterday", "Mon, Mar 9"... */
export function groupByDay<T extends { created_at: string }>(list: readonly T[], now: Date = new Date()): NotificationGroup<T>[] {
  const out: NotificationGroup<T>[] = [];
  const index = new Map<string, NotificationGroup<T>>();
  const sorted = [...list].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  for (const it of sorted) {
    const d = new Date(it.created_at);
    const key = dayKey(d);
    let g = index.get(key);
    if (!g) {
      const rel = dayLabel(d, now);
      const label = rel === 'Today' || rel === 'Tomorrow' || rel === 'Yesterday' ? rel : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : null) });
      g = { key, label, items: [] };
      index.set(key, g);
      out.push(g);
    }
    g.items.push(it);
  }
  return out;
}

export const unreadCount = (list: readonly { read_at: string | null }[]): number => list.reduce((n, x) => n + (x.read_at ? 0 : 1), 0);

/** Notification categories used for the local push toggles. Unknown kinds fall into `other`. */
export type NotifCategory = 'deadlines' | 'grades' | 'doubts' | 'regrades' | 'course' | 'community' | 'other';
export const NOTIF_CATEGORIES: { id: NotifCategory; label: string; hint: string }[] = [
  { id: 'deadlines', label: 'Deadlines and reminders', hint: 'Due soon, new assignments, schedule changes' },
  { id: 'grades', label: 'Grades and feedback', hint: 'Published grades, returned work' },
  { id: 'doubts', label: 'Doubts and replies', hint: 'Answers, status changes, new questions' },
  { id: 'regrades', label: 'Regrade requests', hint: 'Requests and decisions' },
  { id: 'course', label: 'Course announcements', hint: 'Posts, notes, roster changes' },
  { id: 'community', label: 'Community', hint: 'Group replies and moderation notices' },
  { id: 'other', label: 'Everything else', hint: 'Anything not listed above' },
];

/** Map a server `kind` (or the ref type) to a category by keyword; tolerant of naming (`doubt_reply`, `grade_published`...). */
export function categoryFor(kind: string | null | undefined, refType?: string | null): NotifCategory {
  const k = `${kind ?? ''} ${refType ?? ''}`.toLowerCase();
  if (/regrade|redress/.test(k)) return 'regrades';
  if (/doubt|reply|answer/.test(k)) return 'doubts';
  if (/grade|graded|feedback|return|score|excused/.test(k)) return 'grades';
  if (/due|deadline|remind|assignment|quiz|schedule|agenda|missing|late|submission_received/.test(k)) return 'deadlines';
  if (/group|community|mod|report|warn|ban/.test(k)) return 'community';
  if (/course|post|announce|roster|note/.test(k)) return 'course';
  return 'other';
}

export type PushPrefs = Record<NotifCategory, boolean>;
export const DEFAULT_PUSH_PREFS: PushPrefs = { deadlines: true, grades: true, doubts: true, regrades: true, course: true, community: true, other: true };
export const PUSH_PREFS_KEY = 'turnin.push_prefs';

/** Parse the stored JSON defensively; missing / invalid values fall back to enabled. */
export function parsePushPrefs(raw: string | null | undefined): PushPrefs {
  const out = { ...DEFAULT_PUSH_PREFS };
  if (!raw) return out;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    for (const c of NOTIF_CATEGORIES) if (typeof o[c.id] === 'boolean') out[c.id] = o[c.id] as boolean;
  } catch {
    // keep defaults
  }
  return out;
}

/** Should a push with this payload be shown while the app is in the foreground? */
export function shouldShowPush(prefs: PushPrefs, data: { kind?: unknown; ref?: { type?: string } | null } | null | undefined): boolean {
  const kind = typeof data?.kind === 'string' ? data.kind : null;
  return prefs[categoryFor(kind, data?.ref?.type ?? null)];
}
