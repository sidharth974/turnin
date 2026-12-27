import { activeFilterCount, clusters, DEFAULT_FILTER, filterMatches, matrix, participants, type MatchLite } from '../cohort';
import { matchTone, percentLabel, reasonText, RISK_LABEL } from '../copy';
import { blockStarts, buildRows, concatFiles, coverage, mapRangesToFiles, normalizeRanges, segmentText, textDoc } from '../ranges';
import { addedRanges, buildFrames, contentFiles, elapsedLabel, frameDelay, type RevisionLike } from '../replay';

describe('range mapping', () => {
  it('joins files sorted by name with a single newline, like the server', () => {
    const d = concatFiles({ 'b.py': 'BBB', 'a.py': 'AA', 'c.py': '' });
    expect(d.text).toBe('AA\nBBB\n');
    expect(d.parts).toEqual([
      { name: 'a.py', start: 0, end: 2 },
      { name: 'b.py', start: 3, end: 6 },
      { name: 'c.py', start: 7, end: 7 },
    ]);
  });
  it('normalizes: clamps, drops empties, sorts and merges touching ranges', () => {
    expect(normalizeRanges([[5, 9], [0, 3], [3, 4], [8, 20], [7, 7], ['x', 1], null], 12)).toEqual([[0, 4], [5, 12]]);
    expect(normalizeRanges('nope', 10)).toEqual([]);
  });
  it('segments text into plain and matched parts', () => {
    expect(segmentText('0123456789', [[2, 4], [6, 8]])).toEqual([
      { text: '01', hit: false, start: 0 },
      { text: '23', hit: true, start: 2 },
      { text: '45', hit: false, start: 4 },
      { text: '67', hit: true, start: 6 },
      { text: '89', hit: false, start: 8 },
    ]);
    expect(segmentText('0123456789', [[2, 8]], 4, 6)).toEqual([{ text: '45', hit: true, start: 4 }]);
  });
  it('maps document ranges back onto each file (relative offsets)', () => {
    const d = concatFiles({ 'a.py': 'hello\nworld', 'b.py': 'second file' });
    // "world" = 6..11, "second" = 12..18, spanning the separator range 9..14 touches both files
    const v = mapRangesToFiles(d, [[6, 11], [9, 14]]);
    expect(v[0]!.ranges).toEqual([[6, 11], [9, 11]]);
    expect(v[1]!.ranges).toEqual([[0, 2]]);
    expect(v[0]!.matched).toBe(7);
  });
  it('builds highlighted rows per line with file headers and finds matched blocks', () => {
    const d = concatFiles({ 'a.py': 'x = 1\ny = 2\nz = 3', 'b.py': 'q' });
    const rs = normalizeRanges([[6, 17]], d.text.length); // lines 2 and 3 of a.py
    const rows = buildRows(d, rs, { headers: true });
    expect(rows[0]).toMatchObject({ kind: 'header', file: 'a.py' });
    const lines = rows.filter((r) => r.kind === 'line');
    expect(lines.map((r) => r.kind === 'line' && r.hit)).toEqual([false, true, true, false]);
    expect(blockStarts(rows)).toEqual([2]);
    expect(coverage(rs, d.text.length)).toBeCloseTo(11 / d.text.length);
  });
  it('treats written answers as one document', () => {
    const d = textDoc('one two three');
    const rows = buildRows(d, [[4, 7]], { headers: false });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'line', hit: true });
  });
});

const rev = (seq: number, at: string, content: RevisionLike['content'], extra: Partial<RevisionLike> = {}): RevisionLike => ({ id: String(seq), seq, at, content, typed_chars: 0, blocked_paste_chars: 0, unexplained_chars: 0, ...extra });

describe('replay reconstruction', () => {
  it('reads code and written revisions', () => {
    expect(contentFiles({ files: { 'a.py': 'x' } })).toEqual({ 'a.py': 'x' });
    expect(contentFiles({ text: 'hello' })).toEqual({ answer: 'hello' });
    expect(contentFiles(null)).toEqual({});
  });
  it('finds added lines between drafts', () => {
    expect(addedRanges('a\nb', 'a\nb')).toEqual([]);
    expect(addedRanges('a\nb', 'a\nnew line\nb')).toEqual([[2, 10]]);
    expect(addedRanges('', 'first')).toEqual([[0, 5]]);
    expect(addedRanges('a\nb\nc', 'a\nc')).toEqual([]); // deletion adds nothing
    expect(addedRanges('x = 1', '    x = 2')).toEqual([[4, 9]]); // leading whitespace is not highlighted
  });
  it('builds frames in sequence order with markers and gaps', () => {
    const frames = buildFrames([
      rev(2, '2026-01-01T10:10:00Z', { files: { 'a.py': 'a\nb\npasted block' } }, { typed_chars: 3, blocked_paste_chars: 40, unexplained_chars: 14 }),
      rev(1, '2026-01-01T10:00:00Z', { files: { 'a.py': 'a\nb' } }, { typed_chars: 3 }),
    ]);
    expect(frames.map((f) => f.seq)).toEqual([1, 2]);
    expect(frames[0]!.gapSeconds).toBe(0);
    expect(frames[1]!.gapSeconds).toBe(600);
    expect(frames[1]!.markers).toEqual(['paste', 'unexplained', 'gap']);
    expect(frames[1]!.added['a.py']).toEqual([[4, 16]]);
    expect(frames[1]!.addedChars).toBe(12);
    expect(elapsedLabel(frames, 1)).toBe('10 min');
    expect(elapsedLabel([], 0)).toBe('0 min');
  });
  it('speeds up playback', () => {
    expect(frameDelay(1)).toBeGreaterThan(frameDelay(8));
    expect(frameDelay(1000)).toBeGreaterThanOrEqual(60);
  });
});

const m = (id: string, a: string, b: string, score: number, status: MatchLite['status'] = 'open', kind: MatchLite['kind'] = 'code'): MatchLite => ({ id, submission_a: a, submission_b: b, name_a: a.toUpperCase(), name_b: b.toUpperCase(), score, status, kind });

describe('cohort summary and filters', () => {
  const matches = [m('1', 'a', 'b', 0.9), m('2', 'b', 'c', 0.7), m('3', 'd', 'e', 0.4), m('4', 'a', 'f', 0.65, 'dismissed'), m('5', 'g', 'h', 0.5, 'confirmed', 'text')];
  it('ranks participants by their highest score', () => {
    const ps = participants(matches);
    expect(ps[0]).toMatchObject({ id: 'a', max: 0.9 });
    expect(ps.find((p) => p.id === 'b')).toMatchObject({ matches: 2, max: 0.9 });
  });
  it('groups connected students above the threshold and ignores dismissed matches', () => {
    const g = clusters(matches, 0.6);
    expect(g).toHaveLength(1);
    expect(g[0]!.ids.sort()).toEqual(['a', 'b', 'c']);
    expect(g[0]!.max).toBe(0.9);
  });
  it('builds a symmetric score matrix', () => {
    const ps = participants(matches).filter((p) => ['a', 'b', 'c'].includes(p.id));
    const grid = matrix(ps, matches);
    const ia = ps.findIndex((p) => p.id === 'a');
    const ib = ps.findIndex((p) => p.id === 'b');
    expect(grid[ia]![ib]).toBe(0.9);
    expect(grid[ib]![ia]).toBe(0.9);
    expect(grid[ia]![ia]).toBeNull();
  });
  it('filters by status, kind and minimum score, sorted by score', () => {
    expect(filterMatches(matches, DEFAULT_FILTER).map((x) => x.id)).toEqual(['1', '2', '3']);
    expect(filterMatches(matches, { status: 'all', kind: 'text', min: 0 }).map((x) => x.id)).toEqual(['5']);
    expect(filterMatches(matches, { status: 'all', kind: 'all', min: 0.65 }).map((x) => x.id)).toEqual(['1', '2', '4']);
    expect(activeFilterCount(DEFAULT_FILTER)).toBe(0);
    expect(activeFilterCount({ status: 'all', kind: 'code', min: 0.7 })).toBe(3);
  });
});

describe('plain-language copy', () => {
  it('explains every server reason code without accusing', () => {
    const codes = ['unexplained_chars_high', 'unexplained_chars_medium', 'paste_attempts_high', 'paste_attempts_medium', 'focus_loss_high', 'focus_loss_medium', 'similarity_confirmed', 'similarity_high', 'similarity_medium', 'low_typing_ratio'];
    for (const c of codes) {
      const t = reasonText(c);
      expect(t.length).toBeGreaterThan(20);
      expect(t).not.toMatch(/cheat|plagiar|guilty|dishonest/i);
    }
    expect(reasonText('unexplained_chars_high', { typed_chars: 10, blocked_paste_chars: 0, unexplained_chars: 812, blur_count: 0, blur_seconds: 0, active_minutes: 3 })).toContain('812');
    expect(reasonText('some_new_code')).toBe('some new code');
  });
  it('labels risk and scores', () => {
    expect(RISK_LABEL.high).toBe('Review suggested');
    expect(percentLabel(0.876)).toBe('88%');
    expect(percentLabel(2)).toBe('100%');
    expect(matchTone(0.9)).toBe('danger');
    expect(matchTone(0.65)).toBe('warn');
    expect(matchTone(0.3)).toBe('neutral');
  });
});
