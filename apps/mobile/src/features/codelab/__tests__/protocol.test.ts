import { DEFAULT_POLICY, encodeEditor, encodeHost, parseEditorMessage, parseFiles, parseHostMessage, type EditorTheme } from '../editor-src/protocol';

const theme: EditorTheme = {
  dark: false, fontFamily: 'monospace', bg: '#ffffff', surface: '#eeeeee', surface2: '#eeeeee', border: '#dddddd', text: '#111111', muted: '#666666',
  accent: '#3340C2', accentSoft: 'rgba(51, 64, 194, 0.08)', selection: 'rgba(51, 64, 194, 0.22)', danger: '#B42318', keyword: '#3340C2', string: '#16794C',
  number: '#9A5A06', comment: '#6A665D', fn: '#1B1A17', type: '#7A3FD0', operator: '#36342F',
};
const init = { type: 'init' as const, token: 'abcdef0123456789', files: { 'main.py': 'print(1)' }, active: 'main.py', mode: 'python', readOnly: false, policy: DEFAULT_POLICY, fontSize: 14, tabSize: 4, theme };

describe('host messages', () => {
  it('round-trips a valid init', () => {
    const m = parseHostMessage(encodeHost(init));
    expect(m).toMatchObject({ type: 'init', active: 'main.py', mode: 'python' });
  });
  it('rejects wrong version, malformed json and unknown types', () => {
    expect(parseHostMessage('not json')).toBeNull();
    expect(parseHostMessage(JSON.stringify({ v: 2, type: 'open', name: 'a.py' }))).toBeNull();
    expect(parseHostMessage(JSON.stringify({ v: 1, type: 'launch_missiles' }))).toBeNull();
    expect(parseHostMessage(null)).toBeNull();
  });
  it('validates file names and sizes', () => {
    expect(parseHostMessage(encodeHost({ type: 'open', name: '../etc/passwd' }))).toBeNull();
    expect(parseHostMessage(encodeHost({ type: 'open', name: 'src/util.c' }))).toEqual({ type: 'open', name: 'src/util.c' });
    expect(parseFiles({ 'a.py': 1 })).toBeNull();
    expect(parseFiles(Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`f${i}.py`, ""])))).toBeNull();
    expect(parseFiles({ 'a.py': 'x'.repeat(600_001) })).toBeNull();
  });
  it('rejects bad colours and fonts in the theme', () => {
    expect(parseHostMessage(encodeHost({ ...init, theme: { ...theme, bg: 'url(http://evil)' } }))).toBeNull();
    expect(parseHostMessage(encodeHost({ ...init, theme: { ...theme, fontFamily: 'x;}body{display:none' } }))).toBeNull();
  });
  it('limits toolbar insertions to a few punctuation characters', () => {
    expect(parseHostMessage(encodeHost({ type: 'cmd', cmd: 'insert', text: '{' }))).toMatchObject({ text: '{' });
    expect(parseHostMessage(encodeHost({ type: 'cmd', cmd: 'insert', text: 'import os' }))).toBeNull();
    expect(parseHostMessage(encodeHost({ type: 'cmd', cmd: 'insert', text: 'abcde' }))).toBeNull();
    expect(parseHostMessage(encodeHost({ type: 'cmd', cmd: 'undo' }))).toEqual({ type: 'cmd', cmd: 'undo' });
  });
  it('validates policy numbers', () => {
    expect(parseHostMessage(encodeHost({ type: 'policy', policy: { ...DEFAULT_POLICY, maxTyped: 100000 } }))).toBeNull();
    expect(parseHostMessage(encodeHost({ type: 'policy', policy: { ...DEFAULT_POLICY, block: true } }))).toMatchObject({ type: 'policy' });
  });
});

describe('editor messages', () => {
  const tok = 'abcdef0123456789';
  it('accepts messages with the right token only', () => {
    expect(parseEditorMessage(encodeEditor({ type: 'typed', n: 5 }, tok), tok)).toEqual({ type: 'typed', n: 5 });
    expect(parseEditorMessage(encodeEditor({ type: 'typed', n: 5 }, 'other'), tok)).toBeNull();
    expect(parseEditorMessage(encodeEditor({ type: 'ready' }, ''), '')).toEqual({ type: 'ready' });
  });
  it('validates blocked messages', () => {
    expect(parseEditorMessage(encodeEditor({ type: 'blocked', chars: 12, via: 'paste' }, tok), tok)).toEqual({ type: 'blocked', chars: 12, via: 'paste' });
    expect(parseEditorMessage(JSON.stringify({ v: 1, token: tok, type: 'blocked', chars: -3, via: 'paste' }), tok)).toBeNull();
    expect(parseEditorMessage(JSON.stringify({ v: 1, token: tok, type: 'blocked', chars: 3, via: 'telepathy' }), tok)).toBeNull();
  });
  it('validates files replies and change events', () => {
    expect(parseEditorMessage(encodeEditor({ type: 'files', id: 'g1', files: { 'a.py': 'x' }, active: 'a.py' }, tok), tok)).toMatchObject({ type: 'files', id: 'g1' });
    expect(parseEditorMessage(encodeEditor({ type: 'change', name: 'bad name!', content: 'x' }, tok), tok)).toBeNull();
  });
});
