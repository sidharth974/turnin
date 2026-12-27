/**
 * Typed message protocol between the app (host) and the CodeMirror document (editor).
 * Pure TypeScript: shared by the editor bundle, the web iframe host, the native WebView host and the jest tests.
 * Everything crossing the boundary is a JSON string; both sides validate every field before acting on it.
 */

export const PROTOCOL_VERSION = 1;
export const MAX_FILES = 20;
export const MAX_TOTAL_CHARS = 600_000;
export const MAX_FILE_NAME = 130;
export const FILE_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}(\/[A-Za-z0-9_][A-Za-z0-9._-]{0,63}){0,2}$/;

export type Files = Record<string, string>;

export type EditorPolicy = {
  /** When true pasting, dropping and bulk insertion are rejected (assignment `paste_policy === 'block'`). */
  block: boolean;
  /** Largest insertion accepted from one typing transaction (swipe keyboards, IME commits, autocorrect). */
  maxTyped: number;
  /** Largest insertion accepted from editor commands (auto-indent, duplicate line, indent selection). */
  maxStructural: number;
  /** Largest burst of typed characters inside one second before a `key_burst` event is logged. */
  burstChars: number;
};

export const DEFAULT_POLICY: EditorPolicy = { block: false, maxTyped: 40, maxStructural: 2000, burstChars: 40 };

export type EditorTheme = {
  dark: boolean;
  fontFamily: string;
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  selection: string;
  danger: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
  fn: string;
  type: string;
  operator: string;
};

export type BlockVia = 'paste' | 'drop' | 'yank' | 'burst' | 'ime' | 'programmatic' | 'middle_click';
export type EditorCommand = 'undo' | 'redo' | 'indent' | 'outdent' | 'insert' | 'find' | 'focus' | 'blur';
export type ShortcutKey = 'run' | 'save' | 'test';

// ---------------------------------------------------------------------------------------------- host -> editor
export type HostMsg =
  | { type: 'init'; token: string; files: Files; active: string; mode: string; readOnly: boolean; policy: EditorPolicy; fontSize: number; tabSize: number; theme: EditorTheme }
  | { type: 'files'; files: Files; active: string }
  | { type: 'open'; name: string }
  | { type: 'addFile'; name: string; content: string }
  | { type: 'renameFile'; from: string; to: string }
  | { type: 'deleteFile'; name: string }
  | { type: 'mode'; mode: string }
  | { type: 'theme'; theme: EditorTheme }
  | { type: 'readOnly'; value: boolean }
  | { type: 'fontSize'; value: number }
  | { type: 'policy'; policy: EditorPolicy }
  | { type: 'cmd'; cmd: EditorCommand; text?: string }
  | { type: 'get'; id: string };

// ---------------------------------------------------------------------------------------------- editor -> host
export type EditorMsg =
  | { type: 'ready' }
  | { type: 'change'; name: string; content: string }
  | { type: 'files'; id: string; files: Files; active: string }
  | { type: 'blocked'; chars: number; via: BlockVia }
  | { type: 'typed'; n: number }
  | { type: 'burst'; n: number }
  | { type: 'shortcut'; key: ShortcutKey }
  | { type: 'error'; message: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown, max = 1_000_000): v is string => typeof v === 'string' && v.length <= max;
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9., %]+\))$/;
const FONT_RE = /^[A-Za-z0-9 ,'"_-]{1,200}$/;
const MODE_RE = /^[a-z][a-z0-9_]{0,20}$/;

export function isFileName(name: unknown): name is string {
  return typeof name === 'string' && name.length <= MAX_FILE_NAME && FILE_NAME_RE.test(name);
}

export function parseFiles(v: unknown): Files | null {
  if (!isObj(v)) return null;
  const names = Object.keys(v);
  if (names.length > MAX_FILES) return null;
  let total = 0;
  const out: Files = {};
  for (const n of names) {
    const c = v[n];
    if (!isFileName(n) || typeof c !== 'string') return null;
    total += c.length;
    if (total > MAX_TOTAL_CHARS) return null;
    out[n] = c;
  }
  return out;
}

export function parsePolicy(v: unknown): EditorPolicy | null {
  if (!isObj(v) || typeof v.block !== 'boolean') return null;
  if (!isNum(v.maxTyped, 1, 500) || !isNum(v.maxStructural, 1, 20000) || !isNum(v.burstChars, 5, 1000)) return null;
  return { block: v.block, maxTyped: v.maxTyped, maxStructural: v.maxStructural, burstChars: v.burstChars };
}

const THEME_COLORS = ['bg', 'surface', 'surface2', 'border', 'text', 'muted', 'accent', 'accentSoft', 'selection', 'danger', 'keyword', 'string', 'number', 'comment', 'fn', 'type', 'operator'] as const;

export function parseTheme(v: unknown): EditorTheme | null {
  if (!isObj(v) || typeof v.dark !== 'boolean' || typeof v.fontFamily !== 'string' || !FONT_RE.test(v.fontFamily)) return null;
  const out: Record<string, unknown> = { dark: v.dark, fontFamily: v.fontFamily };
  for (const k of THEME_COLORS) {
    const c = v[k];
    if (typeof c !== 'string' || !COLOR_RE.test(c)) return null;
    out[k] = c;
  }
  return out as unknown as EditorTheme;
}

const CMDS: readonly string[] = ['undo', 'redo', 'indent', 'outdent', 'insert', 'find', 'focus', 'blur'];

/** Parse and validate a message sent by the app. Returns null for anything malformed. */
export function parseHostMessage(raw: unknown): HostMsg | null {
  let m: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 4_000_000) return null;
    try {
      m = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isObj(m) || m.v !== PROTOCOL_VERSION || typeof m.type !== 'string') return null;
  switch (m.type) {
    case 'init': {
      const files = parseFiles(m.files);
      const policy = parsePolicy(m.policy);
      const theme = parseTheme(m.theme);
      if (!files || !policy || !theme || !isStr(m.token, 100) || m.token.length < 8) return null;
      if (!isStr(m.active, MAX_FILE_NAME) || !isStr(m.mode, 20) || !MODE_RE.test(m.mode) || typeof m.readOnly !== 'boolean') return null;
      if (!isNum(m.fontSize, 8, 40) || !isNum(m.tabSize, 1, 8)) return null;
      return { type: 'init', token: m.token, files, active: m.active, mode: m.mode, readOnly: m.readOnly, policy, fontSize: m.fontSize, tabSize: m.tabSize, theme };
    }
    case 'files': {
      const files = parseFiles(m.files);
      return files && isStr(m.active, MAX_FILE_NAME) ? { type: 'files', files, active: m.active } : null;
    }
    case 'open':
      return isFileName(m.name) ? { type: 'open', name: m.name } : null;
    case 'addFile':
      return isFileName(m.name) && isStr(m.content, MAX_TOTAL_CHARS) ? { type: 'addFile', name: m.name, content: m.content } : null;
    case 'renameFile':
      return isFileName(m.from) && isFileName(m.to) ? { type: 'renameFile', from: m.from, to: m.to } : null;
    case 'deleteFile':
      return isFileName(m.name) ? { type: 'deleteFile', name: m.name } : null;
    case 'mode':
      return isStr(m.mode, 20) && MODE_RE.test(m.mode) ? { type: 'mode', mode: m.mode } : null;
    case 'theme': {
      const theme = parseTheme(m.theme);
      return theme ? { type: 'theme', theme } : null;
    }
    case 'readOnly':
      return typeof m.value === 'boolean' ? { type: 'readOnly', value: m.value } : null;
    case 'fontSize':
      return isNum(m.value, 8, 40) ? { type: 'fontSize', value: m.value } : null;
    case 'policy': {
      const policy = parsePolicy(m.policy);
      return policy ? { type: 'policy', policy } : null;
    }
    case 'cmd': {
      if (!isStr(m.cmd, 20) || !CMDS.includes(m.cmd)) return null;
      // Toolbar insertions are limited to a few punctuation characters: it can never be a paste channel.
      if (m.cmd === 'insert') {
        if (!isStr(m.text, 4) || m.text.length === 0 || /[^\t\n ()[\]{}<>"'`;:,._=+\-*/\\|&!?#%^~@$]/.test(m.text)) return null;
        return { type: 'cmd', cmd: 'insert', text: m.text };
      }
      return { type: 'cmd', cmd: m.cmd as EditorCommand };
    }
    case 'get':
      return isStr(m.id, 64) && m.id.length > 0 ? { type: 'get', id: m.id } : null;
    default:
      return null;
  }
}

const VIAS: readonly string[] = ['paste', 'drop', 'yank', 'burst', 'ime', 'programmatic', 'middle_click'];

/** Parse and validate a message sent by the editor. `token` must match the one given in `init`. */
export function parseEditorMessage(raw: unknown, token: string): EditorMsg | null {
  let m: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 4_000_000) return null;
    try {
      m = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isObj(m) || m.v !== PROTOCOL_VERSION || m.token !== token || typeof m.type !== 'string') return null;
  switch (m.type) {
    case 'ready':
      return { type: 'ready' };
    case 'change':
      return isFileName(m.name) && isStr(m.content, MAX_TOTAL_CHARS) ? { type: 'change', name: m.name, content: m.content } : null;
    case 'files': {
      const files = parseFiles(m.files);
      return files && isStr(m.id, 64) && isStr(m.active, MAX_FILE_NAME) ? { type: 'files', id: m.id, files, active: m.active } : null;
    }
    case 'blocked':
      return isNum(m.chars, 0, 10_000_000) && isStr(m.via, 20) && VIAS.includes(m.via) ? { type: 'blocked', chars: Math.floor(m.chars), via: m.via as BlockVia } : null;
    case 'typed':
      return isNum(m.n, 0, 10_000_000) ? { type: 'typed', n: Math.floor(m.n) } : null;
    case 'burst':
      return isNum(m.n, 0, 10_000_000) ? { type: 'burst', n: Math.floor(m.n) } : null;
    case 'shortcut':
      return m.key === 'run' || m.key === 'save' || m.key === 'test' ? { type: 'shortcut', key: m.key } : null;
    case 'error':
      return isStr(m.message, 500) ? { type: 'error', message: m.message } : null;
    default:
      return null;
  }
}

export const encodeHost = (msg: HostMsg): string => JSON.stringify({ v: PROTOCOL_VERSION, ...msg });
export const encodeEditor = (msg: EditorMsg, token: string): string => JSON.stringify({ v: PROTOCOL_VERSION, token, ...msg });
