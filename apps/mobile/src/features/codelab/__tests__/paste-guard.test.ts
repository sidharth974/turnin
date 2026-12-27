import {
  BurstDetector,
  classifyUserEvent,
  decideClipboardEvent,
  decideTextChange,
  decideTransaction,
  InternalClipboard,
  textDelta,
  viaForInputType,
  type GuardState,
} from '../editor-src/paste-guard';
import { DEFAULT_POLICY, type EditorPolicy } from '../editor-src/protocol';

const block: EditorPolicy = { ...DEFAULT_POLICY, block: true };
const allow: EditorPolicy = { ...DEFAULT_POLICY, block: false };
const state = (clip = '', draggingOwn = false): GuardState => {
  const c = new InternalClipboard();
  if (clip) c.set(clip);
  return { clipboard: c, draggingOwn };
};
const tx = (userEvent: string | null, text: string) => ({ userEvent, inserted: text.length, insertedText: text });

describe('classifyUserEvent', () => {
  it('maps CodeMirror user events', () => {
    expect(classifyUserEvent('input.type')).toBe('type');
    expect(classifyUserEvent('input.type.compose')).toBe('compose');
    expect(classifyUserEvent('input.paste')).toBe('paste');
    expect(classifyUserEvent('input.drop')).toBe('drop');
    expect(classifyUserEvent('move.drop')).toBe('move_drop');
    expect(classifyUserEvent('undo')).toBe('undo');
    expect(classifyUserEvent('input')).toBe('newline');
    expect(classifyUserEvent('input.indent')).toBe('structural');
    expect(classifyUserEvent('delete.backward')).toBe('harmless');
    expect(classifyUserEvent(null)).toBe('none');
    expect(classifyUserEvent('something.else')).toBe('none');
  });
  it('maps beforeinput types', () => {
    expect(viaForInputType('insertFromPaste')).toBe('paste');
    expect(viaForInputType('insertFromDrop')).toBe('drop');
    expect(viaForInputType('insertFromYank')).toBe('yank');
    expect(viaForInputType('insertText')).toBeNull();
  });
});

describe('decideTransaction with paste blocked', () => {
  it('allows ordinary typing and counts it', () => {
    const d = decideTransaction(tx('input.type', 'a'), block, state());
    expect(d).toEqual({ allow: true, blocked: 0, typed: 1 });
  });
  it('rejects a paste and counts the characters', () => {
    const text = 'x'.repeat(120);
    const d = decideTransaction(tx('input.paste', text), block, state());
    expect(d).toMatchObject({ allow: false, blocked: 120, via: 'paste', typed: 0 });
  });
  it('rejects drops and yanks from outside', () => {
    expect(decideTransaction(tx('input.drop', 'abc'), block, state()).via).toBe('drop');
    expect(decideTransaction(tx('input.yank', 'abc'), block, state()).via).toBe('yank');
  });
  it('allows pasting exactly what was copied inside the editor', () => {
    const d = decideTransaction(tx('input.paste', 'for i in range(3):\r\n    pass'), block, state('for i in range(3):\n    pass'));
    expect(d.allow).toBe(true);
    expect(d.typed).toBeGreaterThan(0);
    // anything else is still rejected
    expect(decideTransaction(tx('input.paste', 'something else entirely'), block, state('for i in range(3):')).allow).toBe(false);
  });
  it('rejects bulk "typing" over the threshold (IME, programmatic bursts)', () => {
    const big = 'y'.repeat(DEFAULT_POLICY.maxTyped + 1);
    expect(decideTransaction(tx('input.type', big), block, state())).toMatchObject({ allow: false, via: 'burst' });
    expect(decideTransaction(tx('input.type.compose', big), block, state())).toMatchObject({ allow: false, via: 'ime' });
    expect(decideTransaction(tx('input.type', 'y'.repeat(DEFAULT_POLICY.maxTyped)), block, state()).allow).toBe(true);
  });
  it('rejects unlabelled insertions above a few characters, allows tiny ones', () => {
    expect(decideTransaction(tx(null, 'abcdefghij'), block, state())).toMatchObject({ allow: false, via: 'programmatic' });
    expect(decideTransaction(tx(null, 'abc'), block, state()).allow).toBe(true);
  });
  it('allows auto-indent newlines, undo/redo and editor commands', () => {
    expect(decideTransaction(tx('input', '\n        '), block, state()).allow).toBe(true);
    expect(decideTransaction(tx('input', 'long text that is not whitespace and over the typing threshold!!!'), block, state()).allow).toBe(false);
    expect(decideTransaction(tx('undo', 'z'.repeat(500)), block, state()).allow).toBe(true);
    expect(decideTransaction(tx('redo', 'z'.repeat(500)), block, state()).typed).toBe(500);
    expect(decideTransaction(tx('input.indent', '    '.repeat(30)), block, state()).allow).toBe(true);
    expect(decideTransaction(tx('input.copyline', 'q'.repeat(150)), block, state()).allow).toBe(true);
  });
  it('caps even editor commands at maxStructural', () => {
    expect(decideTransaction(tx('input.indent', ' '.repeat(DEFAULT_POLICY.maxStructural + 1)), block, state()).allow).toBe(false);
  });
  it('allows moving your own selection by drag, not foreign drops', () => {
    expect(decideTransaction(tx('move.drop', 'abc'), block, state('', true)).allow).toBe(true);
    expect(decideTransaction(tx('move.drop', 'abc'), block, state('', false)).allow).toBe(false);
  });
  it('toolbar insertions are limited to 4 characters', () => {
    expect(decideTransaction(tx('input.toolbar', '{'), block, state()).typed).toBe(1);
    expect(decideTransaction(tx('input.toolbar', '12345'), block, state()).allow).toBe(false);
  });
  it('never blocks host loads or pure deletions', () => {
    expect(decideTransaction(tx('turnin.host', 'a'.repeat(5000)), block, state()).allow).toBe(true);
    expect(decideTransaction({ userEvent: 'delete.cut', inserted: 0, insertedText: '' }, block, state()).allow).toBe(true);
  });
});

describe('decideTransaction with paste allowed', () => {
  it('allows a paste but does not count it as typed', () => {
    expect(decideTransaction(tx('input.paste', 'a'.repeat(200)), allow, state())).toEqual({ allow: true, blocked: 0, typed: 0 });
  });
  it('unlabelled bulk insertion is allowed but not typed', () => {
    expect(decideTransaction(tx(null, 'a'.repeat(200)), allow, state())).toEqual({ allow: true, blocked: 0, typed: 0 });
  });
});

describe('decideClipboardEvent', () => {
  it('blocks outside text and counts its length', () => {
    expect(decideClipboardEvent('hello world', 'paste', block, state())).toEqual({ allow: false, blocked: 11, via: 'paste' });
  });
  it('counts unreadable clipboards as one blocked character', () => {
    expect(decideClipboardEvent(null, 'drop', block, state())).toEqual({ allow: false, blocked: 1, via: 'drop' });
  });
  it('allows the internal clipboard and everything when the policy is off', () => {
    expect(decideClipboardEvent('abc', 'paste', block, state('abc')).allow).toBe(true);
    expect(decideClipboardEvent('abc', 'paste', allow, state()).allow).toBe(true);
  });
});

describe('BurstDetector', () => {
  it('fires once when many characters arrive within a second', () => {
    const b = new BurstDetector(40);
    expect(b.push(10, 0)).toBeNull();
    expect(b.push(15, 300)).toBeNull();
    expect(b.push(20, 600)).toBe(45);
    expect(b.push(50, 700)).toBeNull(); // cooldown
    expect(b.push(50, 5000)).toBe(50);
  });
  it('does not fire for steady typing', () => {
    const b = new BurstDetector(40);
    for (let t = 0; t < 10_000; t += 200) expect(b.push(2, t)).toBeNull();
  });
});

describe('plain text fields (GuardedTextArea heuristic)', () => {
  it('computes the delta', () => {
    expect(textDelta('hello world', 'hello brave world')).toEqual({ start: 6, deleted: 0, inserted: 'brave ' });
    expect(textDelta('abc', 'abd')).toEqual({ start: 2, deleted: 1, inserted: 'd' });
    expect(textDelta('same', 'same')).toEqual({ start: 4, deleted: 0, inserted: '' });
  });
  it('allows typing and short autocorrect, rejects pastes above 12 characters', () => {
    expect(decideTextChange('hel', 'hell', { block: true }).allow).toBe(true);
    expect(decideTextChange('teh', 'the', { block: true }).allow).toBe(true);
    expect(decideTextChange('I am teh', 'I am definitely', { block: true }).allow).toBe(true); // replacement of 3 by 10
    const pasted = decideTextChange('Start. ', 'Start. ' + 'lorem ipsum dolor sit amet', { block: true });
    expect(pasted.allow).toBe(false);
    expect(pasted.inserted).toBe(26);
  });
  it('rejects select-all then paste', () => {
    const prev = 'a'.repeat(200);
    expect(decideTextChange(prev, 'b'.repeat(300), { block: true }).allow).toBe(false);
  });
  it('allows anything when the policy is off, and the internal clipboard when set', () => {
    expect(decideTextChange('', 'x'.repeat(300), { block: false }).allow).toBe(true);
    const c = new InternalClipboard();
    c.set('copied from here, long enough');
    expect(decideTextChange('a ', 'a copied from here, long enough', { block: true }, c).allow).toBe(true);
  });
});
