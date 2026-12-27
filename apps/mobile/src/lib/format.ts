/** Pure formatting helpers (unit-tested). Dates use the device locale. */

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/** Largest whole unit: 45m, 3h, 2d. */
export function shortDuration(ms: number): string {
  const a = Math.abs(ms);
  if (a < HOUR) return `${Math.max(1, Math.floor(a / MIN))}m`;
  if (a < DAY) return `${Math.floor(a / HOUR)}h`;
  return `${Math.floor(a / DAY)}d`;
}

/** "Due in 3h", "Due now", "Overdue by 2d". */
export function dueLabel(iso: string, now: number = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  if (Math.abs(diff) < MIN) return 'Due now';
  return diff > 0 ? `Due in ${shortDuration(diff)}` : `Overdue by ${shortDuration(diff)}`;
}

export type DueTone = 'overdue' | 'soon' | 'later';
/** `soon` = within 24 h. Drives the colour of countdowns. */
export function dueTone(iso: string, now: number = Date.now()): DueTone {
  const diff = new Date(iso).getTime() - now;
  if (diff < 0) return 'overdue';
  return diff <= DAY ? 'soon' : 'later';
}

/** "2d 4h left" / "3h 12m left" / "8m left" / "closed". Finer than dueLabel; for countdown labels. */
export function timeLeft(iso: string, now: number = Date.now()): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return 'closed';
  const h = Math.floor(ms / HOUR);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h left`;
  const m = Math.floor((ms % HOUR) / MIN);
  return h > 0 ? `${h}h ${m}m left` : `${Math.max(1, m)}m left`;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayLabel(date: Date, now: Date = new Date()): string {
  const diff = Math.round((startOfDay(date) - startOfDay(now)) / DAY);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : null),
  });
}

export function timeLabel(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "Today · 3:00 PM" */
export function dayTimeLabel(date: Date, now: Date = new Date()): string {
  return `${dayLabel(date, now)} · ${timeLabel(date)}`;
}

export function dateTimeLabel(iso: string | null | undefined, now: Date = new Date()): string {
  return iso ? dayTimeLabel(new Date(iso), now) : '';
}

export function relativeTime(iso: string, now: number = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}d ago` : new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(n < 100 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function compactNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}

/** "18/20" (trailing zeros trimmed). */
export function formatScore(score: number | null | undefined, points: number | null | undefined): string {
  if (score == null) return points != null ? `-/${trim(points)}` : '-';
  return points != null ? `${trim(score)}/${trim(points)}` : trim(score);
}
const trim = (n: number) => String(Math.round(n * 100) / 100);

/** 0..1 -> "86%". */
export function percent(x: number | null | undefined): string {
  return x == null || Number.isNaN(x) ? '-' : `${Math.round(x * 100)}%`;
}

/** "Siddharth Shinde" -> "SS"; "ada" -> "A". */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** Pluralise: plural(2, 'course') -> "2 courses". */
export function plural(n: number, word: string, pluralWord = `${word}s`): string {
  return `${n} ${n === 1 ? word : pluralWord}`;
}
