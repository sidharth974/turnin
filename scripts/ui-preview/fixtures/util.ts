// Shared helpers for the preview fixtures: deterministic ids and times relative to "now".
export const NOW: number = process.env.PREVIEW_NOW ? Date.parse(process.env.PREVIEW_NOW) : Date.now();
export const H = 3_600_000;
export const D = 24 * H;
/** ISO timestamp `ms` from now (negative = past). */
export const at = (ms: number): string => new Date(NOW + ms).toISOString();
export const ago = (ms: number): string => at(-ms);

/** Deterministic uuid-shaped id: namespace picks the entity family, n the instance. */
export const uid = (ns: number, n: number): string =>
  `${ns.toString(16).padStart(8, '0')}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

export const NS = {
  user: 1, course: 2, assignment: 3, submission: 4, post: 5, doubt: 6, reply: 7, group: 8, gpost: 9, comment: 10, notif: 11,
  match: 12, case: 13, regrade: 14, test: 15, question: 16, run: 17, roster: 18, report: 19, modlog: 20, attachment: 21,
  revision: 22, institution: 23, student: 24,
} as const;

/** Cheap deterministic hash (0..n-1) so generated data is stable between runs. */
export const hash = (...parts: (string | number)[]): number => {
  let h = 2166136261;
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
