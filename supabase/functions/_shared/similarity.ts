/**
 * Similarity engine: language-agnostic code tokenizer (comments/whitespace removed, identifiers and literals
 * normalised), k-gram hashing with winnowing (Schleimer, Wilkerson, Aiken 2003), pairwise scoring and matched
 * ranges mapped back to original character offsets. Written answers use word shingles through the same machinery.
 * Pure TypeScript, no platform APIs.
 */

export interface Token {
  /** Normalised text used for comparison. */
  t: string;
  /** Offsets into the ORIGINAL source: [start, end). */
  start: number;
  end: number;
}

export type Range = [number, number];

// ------------------------------------------------------------------ tokenizer

type Style = { line: string[]; block: [string, string][]; directives: boolean; tripleQuotes: boolean; ci?: boolean };
const C_STYLE: Style = { line: ['//'], block: [['/*', '*/']], directives: true, tripleQuotes: false };
const STYLES: Record<string, Style> = {
  python: { line: ['#'], block: [], directives: false, tripleQuotes: true },
  ruby: { line: ['#'], block: [['=begin', '=end']], directives: false, tripleQuotes: false },
  bash: { line: ['#'], block: [], directives: false, tripleQuotes: false },
  perl: { line: ['#'], block: [], directives: false, tripleQuotes: false },
  r: { line: ['#'], block: [], directives: false, tripleQuotes: false },
  sql: { line: ['--'], block: [['/*', '*/']], directives: false, tripleQuotes: false, ci: true },
  lua: { line: ['--'], block: [['--[[', ']]']], directives: false, tripleQuotes: false },
  haskell: { line: ['--'], block: [['{-', '-}']], directives: false, tripleQuotes: false },
  php: { line: ['//', '#'], block: [['/*', '*/']], directives: false, tripleQuotes: false },
  c: C_STYLE,
  cpp: C_STYLE,
  java: { ...C_STYLE, directives: false },
  javascript: { ...C_STYLE, directives: false },
  typescript: { ...C_STYLE, directives: false },
  go: { ...C_STYLE, directives: false },
  rust: { ...C_STYLE, directives: false },
  kotlin: { ...C_STYLE, directives: false, tripleQuotes: true },
  csharp: C_STYLE,
  dart: { ...C_STYLE, directives: false },
  scala: { ...C_STYLE, directives: false },
};
// unknown language: both comment families, directives are skipped when they look like C preprocessing
const GENERIC: Style = { line: ['//', '#'], block: [['/*', '*/']], directives: true, tripleQuotes: true };

const KEYWORDS = new Set(
  (
    'if else elif elsif elseif unless for foreach while do loop until break continue return switch case default match when ' +
    'def fn func function fun proc sub lambda class struct enum union interface trait impl object module namespace package ' +
    'import include using from as export extends implements new delete this self super static final const let var val mut ' +
    'public private protected internal abstract virtual override async await yield try catch except finally throw throws raise ' +
    'with in is not and or xor null nil none None true false True False void int integer long short byte char float double bool boolean string ' +
    'unsigned signed auto typedef typeof sizeof begin end then select where group order by having insert update create table into values set ' +
    'print println printf scanf puts echo type of use pub mod crate where defer go chan range map fallthrough goto volatile extern register inline operator template typename'
  ).split(' '),
);

const OPS = [
  '>>>=', '<<=', '>>=', '>>>', '...', '**=', '//=', '===', '!==', '<=>', '&&=', '||=', '??=',
  '->', '=>', '::', '++', '--', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '**', '//', '??', '?.', ':=', '..',
];
const OPS_BY_FIRST = new Map<string, string[]>();
for (const o of OPS) OPS_BY_FIRST.set(o[0]!, [...(OPS_BY_FIRST.get(o[0]!) ?? []), o]);

const isDigit = (c: string) => c >= '0' && c <= '9';
const idStart = /[\p{L}_$]/u;
const idPart = /[\p{L}\p{N}_$]/u;
const DIRECTIVE = /^#[ \t]*(include|import|pragma|ifdef|ifndef|if|else|elif|endif|undef|error|line|region|endregion)\b/;

export function tokenizeCode(src: string, lang?: string): Token[] {
  const style = (lang && STYLES[lang]) || GENERIC;
  const out: Token[] = [];
  const n = src.length;
  let i = 0;
  let lineStart = true;

  const skipToEol = (from: number) => {
    let j = from;
    while (j < n && src[j] !== '\n') j++;
    return j;
  };

  while (i < n) {
    const c = src[i]!;
    if (c === '\n') {
      lineStart = true;
      i++;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v' || c === '\ufeff') {
      i++;
      continue;
    }
    const wasLineStart = lineStart;
    lineStart = false;

    // preprocessor / shebang lines carry no logic worth comparing
    if (c === '#' && style.directives && wasLineStart && DIRECTIVE.test(src.slice(i, i + 24))) {
      i = skipToEol(i);
      continue;
    }
    if (c === '#' && wasLineStart && src[i + 1] === '!') {
      i = skipToEol(i);
      continue;
    }
    if (style.directives && c === '#' && wasLineStart && /^#[ \t]*define\b/.test(src.slice(i, i + 16))) {
      i += src.slice(i, i + 16).match(/^#[ \t]*define/)![0].length;
      continue;
    }

    // block comments (ruby =begin must start the line)
    let handled = false;
    for (const [open, close] of style.block) {
      if (src.startsWith(open, i) && (open !== '=begin' || wasLineStart)) {
        const e = src.indexOf(close, i + open.length);
        i = e < 0 ? n : e + close.length;
        handled = true;
        break;
      }
    }
    if (handled) continue;
    // lua long comments handled above via '--[['; line comments next
    for (const lc of style.line) {
      if (src.startsWith(lc, i)) {
        i = skipToEol(i);
        handled = true;
        break;
      }
    }
    if (handled) continue;

    // strings
    if (c === '"' || c === "'" || c === '`') {
      const start = i;
      if (style.tripleQuotes && c !== '`' && src.startsWith(c.repeat(3), i)) {
        const e = src.indexOf(c.repeat(3), i + 3);
        i = e < 0 ? n : e + 3;
        out.push({ t: 'S', start, end: i });
        continue;
      }
      let j = i + 1;
      const multiline = c === '`';
      while (j < n) {
        const d = src[j]!;
        if (d === '\\') {
          j += 2;
          continue;
        }
        if (d === c) {
          j++;
          break;
        }
        if (d === '\n' && !multiline) break;
        j++;
      }
      const closed = src[j - 1] === c && j - 1 > i;
      if (c === "'" && !closed) {
        // lifetime / quote mark in languages where ' is not a string delimiter
        out.push({ t: "'", start: i, end: i + 1 });
        i++;
        continue;
      }
      i = Math.min(j, n);
      out.push({ t: 'S', start, end: i });
      continue;
    }

    // numbers
    if (isDigit(c) || (c === '.' && isDigit(src[i + 1] ?? ''))) {
      const start = i;
      i++;
      while (i < n) {
        const d = src[i]!;
        if (/[0-9a-zA-Z_.]/.test(d)) {
          if ((d === 'e' || d === 'E') && (src[i + 1] === '+' || src[i + 1] === '-') && isDigit(src[i + 2] ?? '')) i++;
          // `1..2` (range) or `5.method`: stop before a second dot
          if (d === '.' && (src[i + 1] === '.' || !isDigit(src[i + 1] ?? ''))) break;
          i++;
        } else break;
      }
      out.push({ t: 'N', start, end: i });
      continue;
    }

    // identifiers / keywords
    if (idStart.test(c)) {
      const start = i;
      i++;
      while (i < n && idPart.test(src[i]!)) i++;
      const word = src.slice(start, i);
      out.push({ t: KEYWORDS.has(word) || (style.ci && KEYWORDS.has(word.toLowerCase())) ? word.toLowerCase() : 'ID', start, end: i });
      continue;
    }

    // operators and punctuation
    const cands = OPS_BY_FIRST.get(c);
    let op = c;
    if (cands) for (const o of cands) if (o.length > op.length && src.startsWith(o, i)) op = o;
    out.push({ t: op, start: i, end: i + op.length });
    i += op.length;
  }
  return out;
}

/** Word tokens for prose: lower-cased, punctuation dropped, offsets kept. */
export function tokenizeText(src: string): Token[] {
  const out: Token[] = [];
  const re = /[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) out.push({ t: m[0].toLowerCase().replace(/’/g, "'"), start: m.index, end: m.index + m[0].length });
  return out;
}

// ------------------------------------------------------------------ hashing + winnowing

export interface Params {
  /** tokens per k-gram */
  k: number;
  /** winnowing window (in k-grams): any shared run of >= k + w - 1 tokens yields a shared fingerprint */
  w: number;
}
export const CODE_PARAMS: Params = { k: 8, w: 4 };
export const TEXT_PARAMS: Params = { k: 5, w: 3 };

function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 53-bit combined hash of the k tokens starting at i (two independent 32-bit mixes). */
function kgramHashes(tokens: Token[], k: number): number[] {
  const th = tokens.map((t) => hashString(t.t));
  const out: number[] = [];
  for (let i = 0; i + k <= tokens.length; i++) {
    let a = 0x9747b28c;
    let b = 0x85ebca6b;
    for (let j = 0; j < k; j++) {
      const x = th[i + j]!;
      a = Math.imul(a ^ x, 0x5bd1e995) + j;
      a ^= a >>> 15;
      b = Math.imul(b + x, 0xcc9e2d51) ^ (b >>> 13);
    }
    out.push((a >>> 0) * 0x200000 + ((b >>> 0) & 0x1fffff));
  }
  return out;
}

/** Winnowing: from each window of w hashes keep the minimum (rightmost on ties). Returns [hash, position] pairs. */
function winnow(hashes: number[], w: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (hashes.length === 0) return out;
  if (hashes.length <= w) {
    let min = 0;
    for (let i = 1; i < hashes.length; i++) if (hashes[i]! <= hashes[min]!) min = i;
    return [[hashes[min]!, min]];
  }
  let last = -1;
  for (let s = 0; s + w <= hashes.length; s++) {
    let min = s;
    for (let i = s + 1; i < s + w; i++) if (hashes[i]! <= hashes[min]!) min = i;
    if (min !== last) {
      out.push([hashes[min]!, min]);
      last = min;
    }
  }
  return out;
}

export interface Doc {
  id: string;
  kind: 'code' | 'text';
  source: string;
  tokens: Token[];
  params: Params;
  /** k-gram hash at every token position (length = tokens - k + 1) */
  hashes: number[];
  /** token positions covered by a starter-code k-gram: ignored everywhere */
  masked: Uint8Array;
  /** selected fingerprints -> k-gram start positions (starter-masked ones removed) */
  fps: Map<number, number[]>;
  /** tokens that are not starter code */
  effective: number;
}

export interface StarterSet {
  hashes: Set<number>;
}

/** Fingerprints every k-gram of the starter files, to be excluded from all comparisons. */
export function buildStarter(files: string[], kind: 'code' | 'text' = 'code', lang?: string, params?: Params): StarterSet {
  const p = params ?? (kind === 'code' ? CODE_PARAMS : TEXT_PARAMS);
  const hashes = new Set<number>();
  for (const f of files) {
    const toks = kind === 'code' ? tokenizeCode(f, lang) : tokenizeText(f);
    for (const h of kgramHashes(toks, p.k)) hashes.add(h);
  }
  return { hashes };
}

export function makeDoc(id: string, source: string, kind: 'code' | 'text', opts: { lang?: string; starter?: StarterSet; params?: Params } = {}): Doc {
  const params = opts.params ?? (kind === 'code' ? CODE_PARAMS : TEXT_PARAMS);
  const tokens = kind === 'code' ? tokenizeCode(source, opts.lang) : tokenizeText(source);
  const hashes = kgramHashes(tokens, params.k);
  const masked = new Uint8Array(tokens.length);
  const starter = opts.starter?.hashes;
  const maskedHash = new Uint8Array(hashes.length);
  if (starter && starter.size) {
    for (let i = 0; i < hashes.length; i++) {
      if (starter.has(hashes[i]!)) {
        maskedHash[i] = 1;
        for (let j = i; j < i + params.k; j++) masked[j] = 1;
      }
    }
  }
  // winnow over the k-grams that survive starter masking (masked k-grams get a max hash so they are never picked)
  const eligible = hashes.map((h, i) => (maskedHash[i] ? Number.MAX_SAFE_INTEGER : h));
  const fps = new Map<number, number[]>();
  for (const [h, pos] of winnow(eligible, params.w)) {
    if (h === Number.MAX_SAFE_INTEGER) continue;
    const arr = fps.get(h);
    if (arr) arr.push(pos);
    else fps.set(h, [pos]);
  }
  let effective = 0;
  for (let i = 0; i < tokens.length; i++) if (!masked[i]) effective++;
  return { id, kind, source, tokens, params, hashes, masked, fps, effective };
}

// ------------------------------------------------------------------ pairwise comparison

export interface PairMatch {
  /** 0..1: the larger of the two coverage ratios (containment of the smaller work in the larger). */
  score: number;
  /** Jaccard of the two fingerprint sets. */
  jaccard: number;
  coverageA: number;
  coverageB: number;
  sharedTokens: number;
  rangesA: Range[];
  rangesB: Range[];
}

const MAX_OCCURRENCES = 4;

function runsToRanges(covered: Uint8Array, tokens: Token[]): Range[] {
  const out: Range[] = [];
  let i = 0;
  while (i < covered.length) {
    if (!covered[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < covered.length && covered[j + 1]) j++;
    out.push([tokens[i]!.start, tokens[j]!.end]);
    i = j + 1;
  }
  return out;
}

/** Compares two documents. Returns null when they share no fingerprint. */
export function comparePair(a: Doc, b: Doc): PairMatch | null {
  if (a.params.k !== b.params.k) throw new Error('incompatible params');
  const k = a.params.k;
  const covA = new Uint8Array(a.tokens.length);
  const covB = new Uint8Array(b.tokens.length);
  let shared = 0;

  const small = a.fps.size <= b.fps.size ? a : b;
  const large = small === a ? b : a;
  for (const [h, posSmall] of small.fps) {
    const posLarge = large.fps.get(h);
    if (!posLarge) continue;
    shared++;
    const pa = small === a ? posSmall : posLarge;
    const pb = small === a ? posLarge : posSmall;
    for (const ia of pa.slice(0, MAX_OCCURRENCES)) {
      for (const ib of pb.slice(0, MAX_OCCURRENCES)) {
        // verify the k tokens really are equal (guards against hash collisions) and not starter code
        let ok = true;
        for (let j = 0; j < k; j++) if (a.tokens[ia + j]!.t !== b.tokens[ib + j]!.t || a.masked[ia + j] || b.masked[ib + j]) ok = false;
        if (!ok) continue;
        // extend left and right while tokens keep matching
        let s = 0;
        while (ia - s - 1 >= 0 && ib - s - 1 >= 0 && !a.masked[ia - s - 1] && !b.masked[ib - s - 1] && a.tokens[ia - s - 1]!.t === b.tokens[ib - s - 1]!.t) s++;
        let e = k;
        while (ia + e < a.tokens.length && ib + e < b.tokens.length && !a.masked[ia + e] && !b.masked[ib + e] && a.tokens[ia + e]!.t === b.tokens[ib + e]!.t) e++;
        for (let j = -s; j < e; j++) {
          covA[ia + j] = 1;
          covB[ib + j] = 1;
        }
      }
    }
  }
  if (shared === 0) return null;
  let ca = 0;
  let cb = 0;
  for (const v of covA) ca += v;
  for (const v of covB) cb += v;
  if (ca === 0) return null;
  const coverageA = a.effective ? Math.min(1, ca / a.effective) : 0;
  const coverageB = b.effective ? Math.min(1, cb / b.effective) : 0;
  const union = a.fps.size + b.fps.size - shared;
  return {
    score: Math.max(coverageA, coverageB),
    jaccard: union ? shared / union : 0,
    coverageA,
    coverageB,
    sharedTokens: Math.max(ca, cb),
    rangesA: runsToRanges(covA, a.tokens),
    rangesB: runsToRanges(covB, b.tokens),
  };
}

// ------------------------------------------------------------------ cohort analysis

export interface CohortItem {
  id: string;
  kind: 'code' | 'text';
  /** code: text of all files joined with concatFiles(); text: the written answer */
  content: string;
  lang?: string;
}

export interface CohortOptions {
  starter?: StarterSet;
  /** report pairs scoring at or above this (default 0.4) */
  minScore?: number;
  /** documents with fewer effective tokens are not compared (default 25 code / 15 text) */
  minTokens?: number;
  /** fingerprints present in more than this share of the cohort are boilerplate (default 0.6, only when cohort >= 12) */
  commonShare?: number;
}

export interface CohortMatch extends PairMatch {
  a: string;
  b: string;
  kind: 'code' | 'text';
}

export function analyzeCohort(items: CohortItem[], opts: CohortOptions = {}): CohortMatch[] {
  const minScore = opts.minScore ?? 0.4;
  const commonShare = opts.commonShare ?? 0.6;
  const docs = items.map((it) => makeDoc(it.id, it.content, it.kind, { lang: it.lang, starter: opts.starter }));
  const out: CohortMatch[] = [];

  for (const kind of ['code', 'text'] as const) {
    const idx = docs.map((d, i) => i).filter((i) => docs[i]!.kind === kind && docs[i]!.effective >= (opts.minTokens ?? (kind === 'code' ? 25 : 15)));
    const n = idx.length;
    if (n < 2) continue;

    // inverted index: fingerprint -> docs (local indices)
    const postings = new Map<number, number[]>();
    idx.forEach((gi, li) => {
      for (const h of docs[gi]!.fps.keys()) {
        const p = postings.get(h);
        if (p) p.push(li);
        else postings.set(h, [li]);
      }
    });
    const maxDf = n >= 12 ? Math.max(3, Math.floor(n * commonShare)) : Infinity;
    const counts = new Map<number, number>();
    for (const p of postings.values()) {
      if (p.length < 2 || p.length > maxDf) continue;
      for (let x = 0; x < p.length; x++) for (let y = x + 1; y < p.length; y++) {
        const key = p[x]! * n + p[y]!;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    for (const [key, shared] of counts) {
      const la = Math.floor(key / n);
      const lb = key % n;
      const a = docs[idx[la]!]!;
      const b = docs[idx[lb]!]!;
      // cheap pruning before the alignment: the shared fingerprints must be a meaningful part of the smaller doc
      if (shared < Math.max(2, Math.ceil(0.15 * Math.min(a.fps.size, b.fps.size)))) continue;
      const m = comparePair(a, b);
      if (m && m.score >= minScore) out.push({ ...m, a: a.id, b: b.id, kind });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}

// ------------------------------------------------------------------ multi-file submissions

export interface FileSpan {
  name: string;
  start: number;
  end: number;
}

/** Joins files (sorted by name) with a single "\n"; ranges returned by the engine index into `text`. */
export function concatFiles(files: Record<string, string>): { text: string; parts: FileSpan[] } {
  const names = Object.keys(files).sort();
  const parts: FileSpan[] = [];
  let text = '';
  for (const name of names) {
    if (text.length) text += '\n';
    const start = text.length;
    text += files[name]!;
    parts.push({ name, start, end: text.length });
  }
  return { text, parts };
}
