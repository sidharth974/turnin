/** Cohort summary of similarity matches (pure): ranked participants, clusters and a score matrix. */
export type MatchLite = { id: string; submission_a: string; submission_b: string; name_a: string; name_b: string; score: number; status: 'open' | 'dismissed' | 'confirmed'; kind: 'code' | 'text' };

export type Participant = { id: string; name: string; max: number; matches: number };
export type Cluster = { ids: string[]; names: string[]; max: number; pairs: number };

export function participants(matches: MatchLite[]): Participant[] {
  const m = new Map<string, Participant>();
  const touch = (id: string, name: string, score: number) => {
    const p = m.get(id) ?? { id, name, max: 0, matches: 0 };
    p.max = Math.max(p.max, score);
    p.matches += 1;
    m.set(id, p);
  };
  for (const x of matches) {
    touch(x.submission_a, x.name_a, x.score);
    touch(x.submission_b, x.name_b, x.score);
  }
  return [...m.values()].sort((a, b) => b.max - a.max || a.name.localeCompare(b.name));
}

/** Connected groups of submissions linked by matches at or above `threshold` (union-find). */
export function clusters(matches: MatchLite[], threshold = 0.6): Cluster[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = parent.get(x) ?? x;
    while ((parent.get(r) ?? r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const names = new Map<string, string>();
  const used = matches.filter((x) => x.score >= threshold && x.status !== 'dismissed');
  for (const x of used) {
    names.set(x.submission_a, x.name_a);
    names.set(x.submission_b, x.name_b);
    parent.set(find(x.submission_a), find(x.submission_b));
  }
  const groups = new Map<string, Cluster>();
  for (const id of names.keys()) {
    const r = find(id);
    const g = groups.get(r) ?? { ids: [], names: [], max: 0, pairs: 0 };
    g.ids.push(id);
    g.names.push(names.get(id)!);
    groups.set(r, g);
  }
  for (const x of used) {
    const g = groups.get(find(x.submission_a))!;
    g.max = Math.max(g.max, x.score);
    g.pairs += 1;
  }
  return [...groups.values()].filter((g) => g.ids.length > 1).sort((a, b) => b.ids.length - a.ids.length || b.max - a.max);
}

/** Score lookup for a matrix of the given participants (order = rows = columns). */
export function matrix(ps: Participant[], matches: MatchLite[]): (number | null)[][] {
  const idx = new Map(ps.map((p, i) => [p.id, i]));
  const grid = ps.map(() => ps.map(() => null as number | null));
  for (const x of matches) {
    const i = idx.get(x.submission_a);
    const j = idx.get(x.submission_b);
    if (i === undefined || j === undefined) continue;
    grid[i]![j] = Math.max(grid[i]![j] ?? 0, x.score);
    grid[j]![i] = Math.max(grid[j]![i] ?? 0, x.score);
  }
  return grid;
}

export type MatchFilter = { status: 'all' | 'open' | 'dismissed' | 'confirmed'; kind: 'all' | 'code' | 'text'; min: number };
export const DEFAULT_FILTER: MatchFilter = { status: 'open', kind: 'all', min: 0.3 };

export function filterMatches<T extends MatchLite>(matches: T[], f: MatchFilter): T[] {
  return matches.filter((m) => (f.status === 'all' || m.status === f.status) && (f.kind === 'all' || m.kind === f.kind) && m.score >= f.min).sort((a, b) => b.score - a.score);
}

export const activeFilterCount = (f: MatchFilter): number => (f.status !== DEFAULT_FILTER.status ? 1 : 0) + (f.kind !== 'all' ? 1 : 0) + (f.min !== DEFAULT_FILTER.min ? 1 : 0);
