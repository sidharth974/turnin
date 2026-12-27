/** Pure helpers for the written-answer editor telemetry (paste blocking heuristics). Unit-tested. */

/** A single text change that inserts more than this many characters at once is treated as a paste (typing, autocorrect and dictation insert far less). */
export const PASTE_THRESHOLD = 40;

export type Change = { accepted: string; typed: number; blocked: number };

/**
 * Classify a controlled-input change. Insertions above the threshold are rejected (the previous text stays) and
 * reported as blocked paste characters; ordinary edits count their net inserted characters as typed.
 */
export function classifyChange(prev: string, next: string, threshold = PASTE_THRESHOLD): Change {
  const delta = next.length - prev.length;
  if (delta > threshold) return { accepted: prev, typed: 0, blocked: delta };
  return { accepted: next, typed: Math.max(0, delta), blocked: 0 };
}
