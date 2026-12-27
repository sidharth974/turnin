/** Pure helpers for the web `<input type="datetime-local">` and date math used by DateTimeField. */

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO string -> `YYYY-MM-DDTHH:mm` in the viewer's local time ('' for null/invalid). */
export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `YYYY-MM-DDTHH:mm` (local) -> ISO string in UTC, or null when empty/invalid. */
export function fromLocalInputValue(v: string | null | undefined): string | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Round up to the next `step` minutes (default start value for deadlines). */
export function roundUpMinutes(date: Date, step = 15): Date {
  const ms = step * 60_000;
  return new Date(Math.ceil(date.getTime() / ms) * ms);
}
