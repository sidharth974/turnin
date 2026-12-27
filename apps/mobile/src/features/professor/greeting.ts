const TITLES = new Set(['dr', 'prof', 'professor', 'mr', 'mrs', 'ms', 'mx', 'miss', 'sir', 'shri', 'smt', 'er']);

/** First usable given name: skips honorifics such as "Dr." / "Prof." ("Dr. Meera Rao" -> "Meera"). */
export function firstName(full: string | null | undefined): string {
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
  const given = parts.find((p) => !TITLES.has(p.toLowerCase().replace(/\.$/, '')));
  return given ?? '';
}
