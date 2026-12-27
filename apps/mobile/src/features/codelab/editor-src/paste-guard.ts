/**
 * Paste policy decisions as pure functions. Shared by the CodeMirror bundle (editor-src/main.ts), the
 * `GuardedTextArea` for written answers and the jest tests. No DOM, no CodeMirror imports.
 *
 * What this is and is not: it makes pasting inside the Turnin editor impossible, records every attempt and counts
 * characters that appear without keystrokes. It cannot see what a student does outside the app; the server flags
 * unexplained characters and similarity, the professor decides.
 */
import type { BlockVia, EditorPolicy } from './protocol';

export type UserEventClass =
  | 'type'
  | 'compose'
  | 'paste'
  | 'drop'
  | 'yank'
  | 'undo'
  | 'redo'
  | 'structural'
  | 'newline'
  | 'move_drop'
  | 'toolbar'
  | 'harmless'
  | 'host'
  | 'none';

/** Map a CodeMirror user-event string (`input.type`, `input.paste`, `delete.cut`, ...) to a class. */
export function classifyUserEvent(ev: string | null | undefined): UserEventClass {
  if (!ev) return 'none';
  if (ev === 'turnin.host') return 'host';
  if (ev === 'input.toolbar') return 'toolbar';
  if (ev === 'undo') return 'undo';
  if (ev === 'redo') return 'redo';
  if (ev.startsWith('input.type.compose')) return 'compose';
  if (ev === 'input.type' || ev === 'input.complete') return 'type';
  if (ev === 'input.paste') return 'paste';
  if (ev === 'input.drop') return 'drop';
  if (ev === 'input.yank' || ev === 'input.yank.kill') return 'yank';
  if (ev === 'move.drop') return 'move_drop';
  if (ev === 'input') return 'newline';
  if (
    ev.startsWith('input.indent') ||
    ev === 'indent' ||
    ev.startsWith('input.copyline') ||
    ev.startsWith('input.comment') ||
    ev.startsWith('input.replace') ||
    ev.startsWith('input.autoindent') ||
    ev.startsWith('input.format')
  ) {
    return 'structural';
  }
  if (ev.startsWith('delete') || ev.startsWith('move') || ev.startsWith('select')) return 'harmless';
  return 'none';
}

/** `beforeinput` inputType values that carry outside text. */
export function viaForInputType(inputType: string): BlockVia | null {
  switch (inputType) {
    case 'insertFromPaste':
    case 'insertFromPasteAsQuotation':
      return 'paste';
    case 'insertFromDrop':
      return 'drop';
    case 'insertFromYank':
      return 'yank';
    default:
      return null;
  }
}

const norm = (s: string) => s.replace(/\r\n?/g, '\n');

/** Private clipboard buffer: text the student copied or cut from inside the editor itself. */
export class InternalClipboard {
  private text = '';
  set(text: string): void {
    this.text = norm(text);
  }
  clear(): void {
    this.text = '';
  }
  get length(): number {
    return this.text.length;
  }
  /** True when `candidate` is exactly what was last copied/cut inside the editor. */
  matches(candidate: string | null | undefined): boolean {
    if (!candidate || this.text.length === 0) return false;
    return norm(candidate) === this.text;
  }
}

export type TxInfo = {
  userEvent: string | null;
  inserted: number;
  insertedText: string;
};

export type GuardState = { clipboard: InternalClipboard; draggingOwn: boolean };

export type Decision = {
  allow: boolean;
  /** Characters rejected (0 when allowed). */
  blocked: number;
  via?: BlockVia;
  /** Characters that count as typed/authored here (typing, undo/redo, auto-indent, internal copy/move). */
  typed: number;
};

const TOOLBAR_MAX = 4;
const PROGRAMMATIC_MAX = 8;
const WS = /^\s*$/;

/**
 * Decide whether one editor transaction may be applied. Rules when `policy.block`:
 * - typing / IME commits up to `maxTyped` characters; more is a bulk insertion and is rejected (`burst`, `ime`);
 * - paste, drop and yank are rejected unless the text is exactly the editor's own private clipboard;
 * - undo/redo, auto-indent, indent, duplicate line, replace are editor commands (bounded by `maxStructural`);
 * - anything without a recognised origin may insert at most a few characters (`programmatic`).
 * Without the policy everything is allowed, but only authored text counts as typed so unexplained characters still show.
 */
export function decideTransaction(tx: TxInfo, policy: EditorPolicy, state: GuardState): Decision {
  const n = tx.inserted;
  const cls = classifyUserEvent(tx.userEvent);
  if (cls === 'host' || n === 0) return { allow: true, blocked: 0, typed: 0 };

  const authored = (typed: number): Decision => ({ allow: true, blocked: 0, typed });
  const reject = (via: BlockVia): Decision => ({ allow: false, blocked: n, via, typed: 0 });

  switch (cls) {
    case 'undo':
    case 'redo':
      return authored(n);
    case 'toolbar':
      return n <= TOOLBAR_MAX ? authored(n) : reject('programmatic');
    case 'harmless':
      return n <= policy.maxStructural ? authored(n) : policy.block ? reject('programmatic') : authored(0);
    case 'move_drop':
      if (state.draggingOwn) return n <= policy.maxStructural ? authored(n) : reject('drop');
      return policy.block && !state.clipboard.matches(tx.insertedText) ? reject('drop') : authored(0);
    case 'paste':
    case 'drop':
    case 'yank': {
      if (state.clipboard.matches(tx.insertedText)) return authored(n);
      return policy.block ? reject(cls) : authored(0);
    }
    case 'structural':
      return n <= policy.maxStructural ? authored(n) : policy.block ? reject('programmatic') : authored(0);
    case 'newline':
      if (WS.test(tx.insertedText) && n <= policy.maxStructural) return authored(n);
      return n <= policy.maxTyped ? authored(n) : policy.block ? reject('programmatic') : authored(0);
    case 'type':
      return n <= policy.maxTyped ? authored(n) : policy.block ? reject('burst') : authored(n);
    case 'compose':
      return n <= policy.maxTyped ? authored(n) : policy.block ? reject('ime') : authored(n);
    default:
      // No recognised origin: a script or an unexpected input path.
      return n <= PROGRAMMATIC_MAX ? authored(n) : policy.block ? reject('programmatic') : authored(0);
  }
}

/** Decision for a DOM `paste`/`drop` event whose plain text is `text` (null when the browser hides it). */
export function decideClipboardEvent(
  text: string | null,
  via: BlockVia,
  policy: EditorPolicy,
  state: GuardState,
): { allow: boolean; blocked: number; via: BlockVia } {
  if (!policy.block) return { allow: true, blocked: 0, via };
  if (text !== null && state.clipboard.matches(text)) return { allow: true, blocked: 0, via };
  return { allow: false, blocked: text === null ? 1 : text.length, via };
}

/** Detects implausible typing speed (many characters inside one second). */
export class BurstDetector {
  private stamps: { t: number; n: number }[] = [];
  private lastFired = -Infinity;
  constructor(
    private limit = 40,
    private windowMs = 1000,
    private cooldownMs = 3000,
  ) {}
  setLimit(limit: number) {
    this.limit = limit;
  }
  /** Record `n` typed characters at time `t`; returns the burst size when the limit is reached. */
  push(n: number, t: number): number | null {
    this.stamps.push({ t, n });
    while (this.stamps.length && t - this.stamps[0]!.t > this.windowMs) this.stamps.shift();
    const sum = this.stamps.reduce((a, s) => a + s.n, 0);
    if (sum >= this.limit && t - this.lastFired > this.cooldownMs) {
      this.lastFired = t;
      this.stamps = [];
      return sum;
    }
    return null;
  }
}

// -------------------------------------------------------------------------------- plain text fields (written answers)

export type TextChangeDecision = { allow: boolean; inserted: number; deleted: number; insertedText: string };
export const TEXT_FIELD_MAX_INSERT = 12;
const MAX_AUTOCORRECT_DELETE = 40;

/** Delta between two strings via common prefix and suffix. */
export function textDelta(prev: string, next: string): { start: number; deleted: number; inserted: string } {
  let s = 0;
  const max = Math.min(prev.length, next.length);
  while (s < max && prev.charCodeAt(s) === next.charCodeAt(s)) s++;
  let e = 0;
  while (e < max - s && prev.charCodeAt(prev.length - 1 - e) === next.charCodeAt(next.length - 1 - e)) e++;
  return { start: s, deleted: prev.length - s - e, inserted: next.slice(s, next.length - e) };
}

/**
 * Heuristic for native text inputs, where the paste event is not available: one change event may add at most 12
 * characters; a replacement of a short span (keyboard autocorrect) may add `deleted + 12`. Anything bigger is a
 * paste or a bulk insertion and is rejected. `clipboard` allows re-inserting text the student copied from the field.
 */
export function decideTextChange(prev: string, next: string, policy: { block: boolean }, clipboard?: InternalClipboard): TextChangeDecision {
  const d = textDelta(prev, next);
  const out = { inserted: d.inserted.length, deleted: d.deleted, insertedText: d.inserted };
  if (!policy.block || d.inserted.length <= TEXT_FIELD_MAX_INSERT) return { allow: true, ...out };
  if (clipboard?.matches(d.inserted)) return { allow: true, ...out };
  const allowed = d.deleted > 0 && d.deleted <= MAX_AUTOCORRECT_DELETE ? Math.max(TEXT_FIELD_MAX_INSERT, d.deleted + TEXT_FIELD_MAX_INSERT) : TEXT_FIELD_MAX_INSERT;
  return { allow: d.inserted.length <= allowed, ...out };
}
