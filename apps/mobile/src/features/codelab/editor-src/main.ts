/**
 * Turnin code editor document (CodeMirror 6). Built by `scripts/build-editor.mjs` into one self-contained HTML
 * string (no network, strict CSP). The app talks to it through the typed bridge in `protocol.ts`.
 *
 * Paste policy: with `policy.block` the editor rejects paste, drop, yank, middle-click paste, IME/bulk insertion and
 * any unexplained programmatic insertion, counts the blocked characters and reports every attempt to the host.
 * Copying inside the editor is allowed through a private clipboard buffer.
 */
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore, redo, undo } from '@codemirror/commands';
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, Transaction, type Extension } from '@codemirror/state';
import {
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

import { languageFor } from './lang-modes';
import { BurstDetector, decideClipboardEvent, decideTransaction, InternalClipboard, viaForInputType, type GuardState } from './paste-guard';
import {
  DEFAULT_POLICY,
  encodeEditor,
  parseHostMessage,
  type BlockVia,
  type EditorMsg,
  type EditorPolicy,
  type EditorTheme,
  type Files,
  type HostMsg,
  type ShortcutKey,
} from './protocol';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (s: string) => void };
    __turninRecv?: (raw: string) => void;
  }
}

const MAX_DOC = 200_000;

// ------------------------------------------------------------------------------------------------ state
let token = '';
let hostOrigin: string | null = null;
let initialised = false;
let policy: EditorPolicy = { ...DEFAULT_POLICY };
let mode = 'plain';
let readOnly = false;
let tabSize = 4;
let active = '';
let escapeTab = false;
const states = new Map<string, EditorState>();
const guard: GuardState = { clipboard: new InternalClipboard(), draggingOwn: false };
const burst = new BurstDetector(DEFAULT_POLICY.burstChars);
let typedPending = 0;
let changeTimer: ReturnType<typeof setTimeout> | null = null;
let lastBlock = { at: 0, chars: 0, via: '' as string };

const langComp = new Compartment();
const roComp = new Compartment();
const tabComp = new Compartment();

const rn = window.ReactNativeWebView;

function send(msg: EditorMsg): void {
  const s = encodeEditor(msg, token);
  try {
    if (rn) rn.postMessage(s);
    else window.parent.postMessage(s, hostOrigin && hostOrigin !== 'null' ? hostOrigin : '*');
  } catch {
    // the host went away: nothing to report to
  }
}

function report(chars: number, via: BlockVia) {
  const now = Date.now();
  // The same attempt can pass two layers (DOM event and transaction filter): report it once.
  if (now - lastBlock.at < 60 && lastBlock.chars === chars && lastBlock.via === via) return;
  lastBlock = { at: now, chars, via };
  send({ type: 'blocked', chars, via });
}

// ------------------------------------------------------------------------------------------------ editor
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.modifier], color: 'var(--syn-keyword)', fontWeight: '600' },
  { tag: [t.string, t.special(t.string), t.regexp, t.character], color: 'var(--syn-string)' },
  { tag: [t.number, t.bool, t.null, t.atom, t.literal], color: 'var(--syn-number)' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: 'var(--syn-comment)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName)), t.labelName], color: 'var(--syn-fn)', fontWeight: '600' },
  { tag: [t.typeName, t.className, t.namespace, t.annotation], color: 'var(--syn-type)' },
  { tag: [t.operator, t.punctuation, t.separator], color: 'var(--syn-op)' },
  { tag: t.invalid, color: 'var(--danger)' },
]);

function copiedText(view: EditorView): string {
  const sel = view.state.selection;
  if (sel.ranges.every((r) => r.empty)) {
    return sel.ranges.map((r) => view.state.doc.lineAt(r.from).text).join('\n') + '\n';
  }
  return sel.ranges
    .filter((r) => !r.empty)
    .map((r) => view.state.sliceDoc(r.from, r.to))
    .join('\n');
}

function shortcut(key: ShortcutKey) {
  return () => {
    send({ type: 'shortcut', key });
    return true;
  };
}

function scheduleChange() {
  if (changeTimer) clearTimeout(changeTimer);
  changeTimer = setTimeout(emitChange, 200);
}

function emitChange() {
  if (changeTimer) clearTimeout(changeTimer);
  changeTimer = null;
  if (!active) return;
  send({ type: 'change', name: active, content: view.state.doc.toString() });
}

function flushTyped() {
  if (typedPending > 0) {
    send({ type: 'typed', n: typedPending });
    typedPending = 0;
  }
}

const guardFilter = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged) return tr;
  if (tr.newDoc.length > MAX_DOC) return [];
  let inserted = 0;
  let text = '';
  tr.changes.iterChanges((_fa, _ta, _fb, _tb, ins) => {
    inserted += ins.length;
    if (text.length < 5000) text += (text ? '\n' : '') + ins.toString();
  });
  const d = decideTransaction({ userEvent: tr.annotation(Transaction.userEvent) ?? null, inserted, insertedText: text }, policy, guard);
  if (d.allow) return tr;
  report(d.blocked, d.via ?? 'programmatic');
  return [];
});

const domGuard = EditorView.domEventHandlers({
  paste(e) {
    const text = e.clipboardData?.getData('text/plain') ?? null;
    const d = decideClipboardEvent(text, 'paste', policy, guard);
    if (!d.allow) {
      e.preventDefault();
      report(d.blocked, 'paste');
      return true;
    }
    return false;
  },
  drop(e) {
    const own = guard.draggingOwn;
    const text = e.dataTransfer?.getData('text/plain') ?? null;
    const d = own ? { allow: true, blocked: 0 } : decideClipboardEvent(text, 'drop', policy, guard);
    if (!d.allow) {
      e.preventDefault();
      report(d.blocked, 'drop');
      return true;
    }
    return false;
  },
  dragover(e) {
    if (policy.block && !guard.draggingOwn) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
      return true;
    }
    return false;
  },
  dragstart() {
    guard.draggingOwn = true;
    return false;
  },
  dragend() {
    guard.draggingOwn = false;
    return false;
  },
  copy(_e, view) {
    guard.clipboard.set(copiedText(view));
    return false;
  },
  cut(_e, view) {
    guard.clipboard.set(copiedText(view));
    return false;
  },
  mousedown(e) {
    // Middle click pastes the X11 selection on Linux.
    if (e.button === 1 && policy.block) {
      e.preventDefault();
      report(1, 'middle_click');
      return true;
    }
    return false;
  },
  auxclick(e) {
    if (e.button === 1 && policy.block) {
      e.preventDefault();
      return true;
    }
    return false;
  },
  beforeinput(e) {
    const via = viaForInputType(e.inputType);
    if (!via || !policy.block) return false;
    const text = e.dataTransfer?.getData('text/plain') ?? e.data ?? null;
    const d = decideClipboardEvent(text, via, policy, guard);
    if (!d.allow) {
      e.preventDefault();
      report(d.blocked, via);
      return true;
    }
    return false;
  },
  keydown(e) {
    if (e.key !== 'Tab' && e.key !== 'Escape') escapeTab = false;
    return false;
  },
});

const updates = EditorView.updateListener.of((u) => {
  if (!u.docChanged) return;
  let typed = 0;
  for (const tr of u.transactions) {
    if (!tr.docChanged) continue;
    let inserted = 0;
    let text = '';
    tr.changes.iterChanges((_fa, _ta, _fb, _tb, ins) => {
      inserted += ins.length;
      if (text.length < 5000) text += (text ? '\n' : '') + ins.toString();
    });
    typed += decideTransaction({ userEvent: tr.annotation(Transaction.userEvent) ?? null, inserted, insertedText: text }, policy, guard).typed;
  }
  if (typed > 0) {
    typedPending += typed;
    const b = burst.push(typed, Date.now());
    if (b !== null) send({ type: 'burst', n: b });
  }
  scheduleChange();
});

function baseExtensions(): Extension[] {
  return [
    guardFilter,
    domGuard,
    updates,
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    drawSelection(),
    dropCursor(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    highlightActiveLine(),
    syntaxHighlighting(highlight, { fallback: true }),
    search({ top: true }),
    tabComp.of([EditorState.tabSize.of(tabSize), indentUnit.of(' '.repeat(tabSize))]),
    langComp.of(languageFor(mode)),
    roComp.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
    EditorView.contentAttributes.of({
      autocorrect: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      'aria-label': 'Code editor. Press Escape then Tab to move focus out of the editor.',
      'data-gramm': 'false',
      translate: 'no',
    }),
    keymap.of([
      { key: 'Mod-Enter', run: shortcut('run'), preventDefault: true },
      { key: 'Ctrl-Enter', run: shortcut('run'), preventDefault: true },
      { key: 'Mod-Shift-Enter', run: shortcut('test'), preventDefault: true },
      { key: 'Ctrl-Shift-Enter', run: shortcut('test'), preventDefault: true },
      { key: 'Mod-s', run: shortcut('save'), preventDefault: true },
      { key: 'Ctrl-s', run: shortcut('save'), preventDefault: true },
      { key: 'Escape', run: () => ((escapeTab = true), false) },
      {
        key: 'Tab',
        run: (v) => {
          if (escapeTab) {
            escapeTab = false;
            return false;
          }
          return indentMore(v);
        },
        shift: (v) => {
          if (escapeTab) {
            escapeTab = false;
            return false;
          }
          return indentLess(v);
        },
      },
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
    ]),
  ];
}

const makeState = (doc: string) => EditorState.create({ doc, extensions: baseExtensions() });

const view = new EditorView({ state: makeState(''), parent: document.getElementById('app')! });

function stash() {
  if (active) states.set(active, view.state);
}

function applyAll(effect: (s: EditorState) => EditorState) {
  stash();
  for (const [k, s] of states) states.set(k, effect(s));
  const cur = states.get(active);
  if (cur) view.setState(cur);
}

function openFile(name: string) {
  if (!states.has(name)) return;
  stash();
  active = name;
  view.setState(states.get(name)!);
}

function allFiles(): Files {
  stash();
  const out: Files = {};
  for (const [k, s] of states) out[k] = s.doc.toString();
  return out;
}

function setTheme(th: EditorTheme) {
  const r = document.documentElement.style;
  r.setProperty('--bg', th.bg);
  r.setProperty('--surface', th.surface);
  r.setProperty('--surface2', th.surface2);
  r.setProperty('--border', th.border);
  r.setProperty('--text', th.text);
  r.setProperty('--muted', th.muted);
  r.setProperty('--accent', th.accent);
  r.setProperty('--accent-soft', th.accentSoft);
  r.setProperty('--selection', th.selection);
  r.setProperty('--danger', th.danger);
  r.setProperty('--syn-keyword', th.keyword);
  r.setProperty('--syn-string', th.string);
  r.setProperty('--syn-number', th.number);
  r.setProperty('--syn-comment', th.comment);
  r.setProperty('--syn-fn', th.fn);
  r.setProperty('--syn-type', th.type);
  r.setProperty('--syn-op', th.operator);
  r.setProperty('--font', th.fontFamily);
  document.documentElement.style.colorScheme = th.dark ? 'dark' : 'light';
}

function setFiles(files: Files, name: string) {
  states.clear();
  for (const [k, v] of Object.entries(files)) states.set(k, makeState(v));
  const first = states.has(name) ? name : (Object.keys(files).sort()[0] ?? '');
  active = first;
  if (first) view.setState(states.get(first)!);
  else view.setState(makeState(''));
}

function handle(msg: HostMsg) {
  switch (msg.type) {
    case 'init':
      return; // handled by the transport (needs origin bookkeeping)
    case 'files':
      setFiles(msg.files, msg.active);
      return;
    case 'open':
      openFile(msg.name);
      return;
    case 'addFile':
      if (states.has(msg.name)) return;
      states.set(msg.name, makeState(msg.content));
      openFile(msg.name);
      return;
    case 'renameFile': {
      stash();
      const s = states.get(msg.from);
      if (!s || states.has(msg.to)) return;
      states.delete(msg.from);
      states.set(msg.to, s);
      if (active === msg.from) active = msg.to;
      return;
    }
    case 'deleteFile': {
      states.delete(msg.name);
      if (active === msg.name) {
        const next = Object.keys(allFiles()).sort()[0] ?? '';
        active = '';
        if (next) openFile(next);
        else view.setState(makeState(''));
      }
      return;
    }
    case 'mode':
      mode = msg.mode;
      applyAll((s) => s.update({ effects: langComp.reconfigure(languageFor(mode)) }).state);
      return;
    case 'theme':
      setTheme(msg.theme);
      return;
    case 'readOnly':
      readOnly = msg.value;
      applyAll((s) => s.update({ effects: roComp.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]) }).state);
      return;
    case 'fontSize':
      document.documentElement.style.setProperty('--font-size', `${msg.value}px`);
      view.requestMeasure();
      return;
    case 'policy':
      policy = msg.policy;
      burst.setLimit(policy.burstChars);
      return;
    case 'get':
      emitChange();
      flushTyped();
      send({ type: 'files', id: msg.id, files: allFiles(), active });
      return;
    case 'cmd':
      switch (msg.cmd) {
        case 'undo':
          undo(view);
          break;
        case 'redo':
          redo(view);
          break;
        case 'indent':
          indentMore(view);
          break;
        case 'outdent':
          indentLess(view);
          break;
        case 'find':
          openSearchPanel(view);
          break;
        case 'focus':
          view.focus();
          break;
        case 'blur':
          view.contentDOM.blur();
          break;
        case 'insert':
          if (!readOnly && msg.text) view.dispatch(view.state.replaceSelection(msg.text), { userEvent: 'input.toolbar', scrollIntoView: true });
          view.focus();
          break;
      }
  }
}

// ------------------------------------------------------------------------------------------------ transport
function applyInit(m: Extract<HostMsg, { type: 'init' }>) {
  token = m.token;
  policy = m.policy;
  burst.setLimit(policy.burstChars);
  mode = m.mode;
  readOnly = m.readOnly;
  tabSize = m.tabSize;
  setTheme(m.theme);
  document.documentElement.style.setProperty('--font-size', `${m.fontSize}px`);
  setFiles(m.files, m.active);
  initialised = true;
}

function receive(raw: unknown, origin: string | null) {
  const msg = parseHostMessage(raw);
  if (!msg) return;
  if (!initialised) {
    if (msg.type !== 'init') return;
    hostOrigin = origin;
    applyInit(msg);
    send({ type: 'ready' });
    return;
  }
  if (!rn && origin !== hostOrigin) return;
  if (msg.type === 'init') return; // a second init is ignored: the channel is bound to the first host
  handle(msg);
}

if (rn) {
  window.__turninRecv = (raw: string) => receive(raw, null);
  const onMsg = (e: Event) => receive((e as MessageEvent).data, null);
  document.addEventListener('message', onMsg);
  window.addEventListener('message', onMsg);
} else {
  window.addEventListener('message', (e: MessageEvent) => {
    if (e.source !== window.parent) return;
    receive(e.data, e.origin);
  });
}

// Capture paste/drop anywhere in the document (e.g. the search panel inputs) while the policy is on.
for (const type of ['paste', 'drop'] as const) {
  document.addEventListener(
    type,
    (e) => {
      if (!policy.block) return;
      const target = e.target as Node | null;
      if (target && view.contentDOM.contains(target)) return; // handled with the internal clipboard rules above
      e.preventDefault();
      e.stopPropagation();
      report(1, type);
    },
    true,
  );
}

setInterval(flushTyped, 1000);
window.addEventListener('pagehide', () => {
  emitChange();
  flushTyped();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    emitChange();
    flushTyped();
  }
});
window.addEventListener('error', (e) => send({ type: 'error', message: String(e.message || 'script error').slice(0, 300) }));

// Signal the host that the document is alive. Before `init` the token is empty.
send({ type: 'ready' });
