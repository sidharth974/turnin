import { allowedLanguages, ensureEntry, fitsLanguage, langInfo, LANGS, totalBytes, validateFileName } from '../languages';
import { diffOutput, formatDuration, formatMemory, stripAnsi } from '../console-text';
import { cutoffOf, isPastCutoff, resultTone, summarizeTests, testLabel } from '../run-view';
import { editorThemeFor } from '../editor-theme';
import { buildPalette, contrast } from '@/theme/tokens';
import { parseTheme } from '../editor-src/protocol';

describe('language map', () => {
  it('covers every seeded language with entry file and hello world', () => {
    const ids = ['python', 'c', 'cpp', 'java', 'javascript', 'typescript', 'go', 'rust', 'kotlin', 'csharp', 'ruby', 'php', 'r', 'sql', 'bash', 'haskell', 'lua', 'dart', 'scala', 'perl'];
    for (const id of ids) {
      expect(LANGS[id]).toBeDefined();
      expect(LANGS[id]!.entry).toMatch(/^[A-Za-z0-9_][A-Za-z0-9._-]*$/);
      expect(LANGS[id]!.hello.length).toBeGreaterThan(5);
    }
    expect(langInfo('java').entry).toBe('Main.java');
    expect(langInfo('nope').entry).toBe('main.txt');
  });
  it('intersects assignment languages with the enabled ones', () => {
    const avail = [
      { id: 'python', label: 'Python', version: '3.12', editor_mode: 'python' },
      { id: 'c', label: 'C', version: 'gcc', editor_mode: 'c' },
    ];
    expect(allowedLanguages(['python', 'java'], avail).map((l) => l.id)).toEqual(['python']);
    expect(allowedLanguages([], avail)).toHaveLength(2);
    expect(allowedLanguages(undefined, avail)).toHaveLength(2);
  });
  it('detects whether a file fits the language and seeds an entry file', () => {
    expect(fitsLanguage('main.py', 'python')).toBe(true);
    expect(fitsLanguage('main.c', 'python')).toBe(false);
    expect(fitsLanguage('Main.R', 'r')).toBe(true);
    expect(Object.keys(ensureEntry({}, 'go'))).toEqual(['main.go']);
    expect(ensureEntry({ 'a.go': '' }, 'go')).toEqual({ 'a.go': '' });
  });
  it('measures bytes like the server (utf-8)', () => {
    expect(totalBytes({ a: 'abc', b: 'é' })).toBe(5);
    expect(totalBytes({ a: '😀' })).toBe(4);
  });
});

describe('file name validation', () => {
  it('accepts server-valid names', () => {
    expect(validateFileName('main.py', [])).toEqual({ ok: true });
    expect(validateFileName('src/util_1.c', [])).toEqual({ ok: true });
  });
  it('rejects bad names with a reason', () => {
    for (const bad of ['', '  ', 'a b.py', '../x.py', '.hidden', 'a/b/c/d/e.py', 'naïve.py', 'x'.repeat(70) + '.py']) {
      const r = validateFileName(bad, []);
      expect(r.ok).toBe(false);
    }
  });
  it('rejects duplicates ignoring case, allows renaming to itself, folder/file clashes, and the 20 file cap', () => {
    expect(validateFileName('MAIN.py', ['main.py']).ok).toBe(false);
    expect(validateFileName('main.py', ['main.py'], { renaming: 'main.py' }).ok).toBe(true);
    expect(validateFileName('src', ['src/a.c']).ok).toBe(false);
    expect(validateFileName('src/a.c/b', ['src/a.c']).ok).toBe(false);
    const many = Array.from({ length: 20 }, (_, i) => `f${i}.py`);
    expect(validateFileName('extra.py', many).ok).toBe(false);
    expect(validateFileName('f0.py', many, { renaming: 'f1.py' }).ok).toBe(false); // duplicate
    expect(validateFileName('g.py', many, { renaming: 'f1.py' }).ok).toBe(true);
  });
});

describe('console text', () => {
  it('strips ANSI colours, cursor codes and control characters', () => {
    expect(stripAnsi('\u001b[31mred\u001b[0m text')).toBe('red text');
    expect(stripAnsi('\u001b[1;32mOK\u001b[0m\r\nnext')).toBe('OK\nnext');
    expect(stripAnsi('a\u001b[2Kb\u001b]0;title\u0007c')).toBe('abc');
    expect(stripAnsi('bell\u0007 nul\u0000 ok\ttab')).toBe('bell nul ok\ttab');
    expect(stripAnsi(null)).toBe('');
  });
  it('formats time and memory', () => {
    expect(formatDuration(12.4)).toBe('12 ms');
    expect(formatDuration(1530)).toBe('1.53 s');
    expect(formatMemory(900)).toBe('900 KB');
    expect(formatMemory(2048)).toBe('2.0 MB');
    expect(formatMemory(null)).toBe('');
  });
  it('diffs expected and actual output by line', () => {
    expect(diffOutput('1\n2\n3\n', '1\n2\n3\n').every((l) => l.kind === 'same')).toBe(true);
    const d = diffOutput('1\n2\n3', '1\nX\n3');
    expect(d.map((l) => l.kind + ':' + l.text)).toEqual(['same:1', 'missing:2', 'extra:X', 'same:3']);
    expect(diffOutput('a', '').map((l) => l.kind)).toEqual(['missing']);
  });
});

describe('test results presentation', () => {
  const results = [
    { id: '1', name: 'sample', passed: true, points: 5, earned: 5 },
    { id: '2', name: 'edge', passed: false, points: 5, earned: 0 },
    { id: '3', is_hidden: true },
    { id: '4', is_hidden: true, passed: true, points: 10, earned: 10 },
  ];
  it('summarises what the student may see', () => {
    expect(summarizeTests(results)).toMatchObject({ visibleTotal: 2, visiblePassed: 1, hidden: 2, earned: 15, possible: 20 });
    expect(summarizeTests(results).hiddenPassed).toBeNull(); // one hidden result is unknown
    expect(summarizeTests([{ id: 'h', is_hidden: true, passed: false }, { id: 'h2', is_hidden: true, passed: true }]).hiddenPassed).toBe(1);
  });
  it('labels and tones', () => {
    expect(testLabel(results[0]!, 0)).toBe('sample');
    expect(testLabel(results[2]!, 2)).toBe('Hidden test 3');
    expect(resultTone(results[1]!)).toBe('fail');
    expect(resultTone(results[2]!)).toBe('hidden');
    expect(resultTone(results[3]!)).toBe('pass');
  });
  it('computes the cutoff like the server fallback', () => {
    expect(cutoffOf({ due_at: '2026-01-02T00:00:00Z', late_policy: { allow_late: false } })).toBe('2026-01-02T00:00:00Z');
    expect(cutoffOf({ due_at: '2026-01-02T00:00:00Z', late_policy: { allow_late: true, cutoff_at: '2026-01-05T00:00:00Z' } })).toBe('2026-01-05T00:00:00Z');
    expect(cutoffOf({ due_at: null, late_policy: { allow_late: true, cutoff_at: null } })).toBeNull();
    expect(isPastCutoff('2026-01-02T00:00:00Z', Date.parse('2026-01-03T00:00:00Z'))).toBe(true);
    expect(isPastCutoff(null)).toBe(false);
  });
});

describe('editor theme', () => {
  it('produces a theme the editor accepts, with readable code colours in every mode', () => {
    for (const mode of ['light', 'dark'] as const) {
      const colors = buildPalette(mode, 'indigo');
      const t = editorThemeFor(colors, mode);
      expect(parseTheme(t)).not.toBeNull();
      for (const k of ['text', 'keyword', 'string', 'number', 'comment', 'type', 'operator'] as const) {
        expect(contrast(t[k], t.bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
