/** Revision timeline reconstruction (pure): frames from `v_revisions`, with the text added since the previous frame. */
import type { RevisionContent } from '@/types/db';

import { normalizeRanges, type Range } from './ranges';

export type RevisionLike = {
  id: string;
  seq: number;
  at: string;
  content: RevisionContent | null;
  typed_chars: number;
  blocked_paste_chars: number;
  unexplained_chars: number;
  inserted_chars?: number;
};

export type MarkerKind = 'paste' | 'unexplained' | 'gap';
export type Frame = {
  index: number;
  seq: number;
  at: number;
  /** Seconds since the previous frame (0 for the first). */
  gapSeconds: number;
  files: Record<string, string>;
  /** Added text per file (relative offsets) compared with the previous frame. */
  added: Record<string, Range[]>;
  addedChars: number;
  typed: number;
  blocked: number;
  unexplained: number;
  markers: MarkerKind[];
};

export const WRITTEN_FILE = 'answer';
export const IDLE_GAP_SECONDS = 300;

/** Content of a revision as a file map: code revisions keep their files, written ones become one `answer` file. */
export function contentFiles(c: RevisionContent | null | undefined): Record<string, string> {
  if (!c) return {};
  if (c.files && typeof c.files === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(c.files)) if (typeof v === 'string') out[k] = v;
    return out;
  }
  if (typeof c.text === 'string') return { [WRITTEN_FILE]: c.text };
  return {};
}

const splitLines = (s: string) => s.split('\n');
const MAX_CELLS = 4_000_000;

/**
 * Ranges of `next` that are new compared with `prev`: lines are matched with a longest-common-subsequence (after
 * trimming the common head and tail); matched lines are unchanged, everything else is reported as added.
 */
export function addedRanges(prev: string, next: string): Range[] {
  if (prev === next) return [];
  const a = splitLines(prev);
  const b = splitLines(next);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const am = a.slice(head, a.length - tail);
  const bm = b.slice(head, b.length - tail);
  const keep = new Array<boolean>(bm.length).fill(false);
  if (am.length && bm.length && am.length * bm.length <= MAX_CELLS) {
    const w = bm.length + 1;
    const dp = new Uint32Array((am.length + 1) * w);
    for (let i = am.length - 1; i >= 0; i--) {
      for (let j = bm.length - 1; j >= 0; j--) {
        dp[i * w + j] = am[i] === bm[j] ? dp[(i + 1) * w + j + 1]! + 1 : Math.max(dp[(i + 1) * w + j]!, dp[i * w + j + 1]!);
      }
    }
    let i = 0;
    let j = 0;
    while (i < am.length && j < bm.length) {
      if (am[i] === bm[j]) {
        keep[j] = true;
        i++;
        j++;
      } else if (dp[(i + 1) * w + j]! >= dp[i * w + j + 1]!) i++;
      else j++;
    }
  }
  // character offsets of every line of `next`
  const starts: number[] = [];
  let pos = 0;
  for (const line of b) {
    starts.push(pos);
    pos += line.length + 1;
  }
  const raw: Range[] = [];
  for (let j = 0; j < bm.length; j++) {
    if (keep[j]) continue;
    const idx = head + j;
    const s = starts[idx]!;
    const lineText = b[idx]!;
    const lead = lineText.length - lineText.trimStart().length;
    const e = s + lineText.length;
    if (e > s + lead) raw.push([s + lead, e]);
  }
  return normalizeRanges(raw, next.length);
}

export function buildFrames(revisions: RevisionLike[]): Frame[] {
  const sorted = [...revisions].sort((x, y) => x.seq - y.seq);
  const frames: Frame[] = [];
  let prev: Record<string, string> = {};
  let prevAt = 0;
  sorted.forEach((r, index) => {
    const files = contentFiles(r.content);
    const added: Record<string, Range[]> = {};
    let addedChars = 0;
    for (const [name, text] of Object.entries(files)) {
      const rs = addedRanges(prev[name] ?? '', text);
      if (rs.length) {
        added[name] = rs;
        addedChars += rs.reduce((a, [s, e]) => a + (e - s), 0);
      }
    }
    const at = Date.parse(r.at);
    const gapSeconds = index === 0 || !Number.isFinite(at) || !prevAt ? 0 : Math.max(0, Math.round((at - prevAt) / 1000));
    const markers: MarkerKind[] = [];
    if (r.blocked_paste_chars > 0) markers.push('paste');
    if (r.unexplained_chars > 0) markers.push('unexplained');
    if (gapSeconds >= IDLE_GAP_SECONDS) markers.push('gap');
    frames.push({ index, seq: r.seq, at: Number.isFinite(at) ? at : 0, gapSeconds, files, added, addedChars, typed: r.typed_chars, blocked: r.blocked_paste_chars, unexplained: r.unexplained_chars, markers });
    prev = files;
    prevAt = Number.isFinite(at) ? at : prevAt;
  });
  return frames;
}

export const PLAY_SPEEDS = [1, 2, 4, 8] as const;
/** Milliseconds one frame is shown while playing at `speed` (frames are revisions, idle time is skipped). */
export const frameDelay = (speed: number): number => Math.max(60, Math.round(900 / Math.max(1, speed)));

export function elapsedLabel(frames: Frame[], index: number): string {
  if (frames.length === 0 || index <= 0) return '0 min';
  const first = frames[0]!.at;
  const cur = frames[Math.min(index, frames.length - 1)]!.at;
  if (!first || !cur) return '';
  const m = Math.max(0, Math.round((cur - first) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
