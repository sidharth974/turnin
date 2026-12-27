/**
 * Similarity range mapping (pure). Mirrors `concatFiles` in supabase/functions/_shared/similarity.ts:
 * for code, offsets index into the submission's files SORTED BY NAME and joined with a single "\n"; for written
 * answers they index into `answer_text`.
 */
export type Range = [number, number];
export type FileSpan = { name: string; start: number; end: number };
export type Doc = { text: string; parts: FileSpan[] };

export function concatFiles(files: Record<string, string>): Doc {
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

export const textDoc = (text: string): Doc => ({ text, parts: [{ name: '', start: 0, end: text.length }] });

/** Clamp to the document, drop empty/invalid, sort and merge overlapping or touching ranges. */
export function normalizeRanges(ranges: unknown, length: number): Range[] {
  if (!Array.isArray(ranges)) return [];
  const clean: Range[] = [];
  for (const r of ranges) {
    if (!Array.isArray(r) || r.length < 2) continue;
    const a = Math.max(0, Math.min(length, Math.floor(Number(r[0]))));
    const b = Math.max(0, Math.min(length, Math.floor(Number(r[1]))));
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) clean.push([a, b]);
  }
  clean.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out: Range[] = [];
  for (const r of clean) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

export type Segment = { text: string; hit: boolean; start: number };

/** Split `text[from, to)` into alternating plain/matched segments using normalized `ranges`. */
export function segmentText(text: string, ranges: Range[], from = 0, to = text.length): Segment[] {
  const out: Segment[] = [];
  let pos = from;
  for (const [a, b] of ranges) {
    if (b <= from) continue;
    if (a >= to) break;
    const s = Math.max(a, from);
    const e = Math.min(b, to);
    if (s > pos) out.push({ text: text.slice(pos, s), hit: false, start: pos });
    if (e > s) out.push({ text: text.slice(s, e), hit: true, start: s });
    pos = Math.max(pos, e);
  }
  if (pos < to) out.push({ text: text.slice(pos, to), hit: false, start: pos });
  return out;
}

export type FileView = { name: string; start: number; end: number; ranges: Range[]; matched: number; total: number };

/** Ranges that fall inside each file, expressed relative to that file. */
export function mapRangesToFiles(doc: Doc, ranges: Range[]): FileView[] {
  return doc.parts.map((p) => {
    const inFile: Range[] = [];
    let matched = 0;
    for (const [a, b] of ranges) {
      const s = Math.max(a, p.start);
      const e = Math.min(b, p.end);
      if (e > s) {
        inFile.push([s - p.start, e - p.start]);
        matched += e - s;
      }
    }
    return { name: p.name, start: p.start, end: p.end, ranges: inFile, matched, total: p.end - p.start };
  });
}

export type DocLine = { kind: 'line'; file: string; no: number; text: string; segments: Segment[]; hit: boolean };
export type DocHeader = { kind: 'header'; file: string; matched: number; total: number };
export type DocRow = DocLine | DocHeader;

/** Rows for a virtualised side-by-side pane: a header per file (code) followed by its lines with highlighted segments. */
export function buildRows(doc: Doc, ranges: Range[], opts: { headers: boolean }): DocRow[] {
  const rows: DocRow[] = [];
  const views = mapRangesToFiles(doc, ranges);
  for (const v of views) {
    if (opts.headers) rows.push({ kind: 'header', file: v.name, matched: v.matched, total: v.total });
    const fileText = doc.text.slice(v.start, v.end);
    let offset = 0;
    const lines = fileText.split('\n');
    lines.forEach((line, i) => {
      const abs0 = v.start + offset;
      const segs = segmentText(doc.text, ranges, abs0, abs0 + line.length);
      rows.push({ kind: 'line', file: v.name, no: i + 1, text: line, segments: segs.length ? segs : [{ text: '', hit: false, start: abs0 }], hit: segs.some((s) => s.hit) });
      offset += line.length + 1;
    });
  }
  return rows;
}

/** Row index of the first line of every matched block (consecutive hit lines form one block). */
export function blockStarts(rows: DocRow[]): number[] {
  const out: number[] = [];
  let inBlock = false;
  rows.forEach((r, i) => {
    if (r.kind === 'header') {
      inBlock = false;
      return;
    }
    if (r.hit && !inBlock) out.push(i);
    inBlock = r.hit;
  });
  return out;
}

export const coverage = (ranges: Range[], length: number): number => (length > 0 ? ranges.reduce((a, [s, e]) => a + (e - s), 0) / length : 0);
