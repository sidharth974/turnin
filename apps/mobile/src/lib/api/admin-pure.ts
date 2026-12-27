// Pure helpers for the admin config editor (no client imports; unit-tested).

/** Parse what an admin typed into a config value: JSON when valid (numbers, booleans, arrays), else a plain string. */
export function parseConfigInput(raw: string): unknown {
  const t = raw.trim();
  if (t === '') return '';
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
}
export const configToText = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));
