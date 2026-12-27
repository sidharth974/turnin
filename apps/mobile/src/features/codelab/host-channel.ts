/**
 * App-side half of the editor bridge (pure, platform independent). The platform components (`CodeEditor.tsx` for
 * native WebView, `CodeEditor.web.tsx` for the sandboxed iframe) give it a `post` function and feed it every raw
 * message that arrives; it validates, performs the handshake and exposes the typed `EditorBridge`.
 */
import type { BlockVia, EditorCommand, EditorMsg, EditorPolicy, EditorTheme, Files, HostMsg, ShortcutKey } from './editor-src/protocol';
import { encodeHost, parseEditorMessage } from './editor-src/protocol';

export interface EditorBridge {
  /** Replace all files (starter reset, loading a draft). */
  setFiles(files: Files, active?: string): void;
  /** Current content of every file, straight from the editor (flushes pending changes first). */
  getFiles(): Promise<{ files: Files; active: string }>;
  openFile(name: string): void;
  addFile(name: string, content?: string): void;
  renameFile(from: string, to: string): void;
  deleteFile(name: string): void;
  setLanguage(mode: string): void;
  setReadOnly(value: boolean): void;
  setFontSize(px: number): void;
  setPolicy(policy: EditorPolicy): void;
  setTheme(theme: EditorTheme): void;
  command(cmd: EditorCommand, text?: string): void;
  focus(): void;
  readonly ready: boolean;
}

export type InitState = {
  files: Files;
  active: string;
  mode: string;
  readOnly: boolean;
  policy: EditorPolicy;
  fontSize: number;
  tabSize: number;
  theme: EditorTheme;
};

export type ChannelHandlers = {
  onReady?: () => void;
  onChange?: (name: string, content: string) => void;
  onBlocked?: (chars: number, via: BlockVia) => void;
  onTyped?: (n: number) => void;
  onBurst?: (n: number) => void;
  onShortcut?: (key: ShortcutKey) => void;
  onError?: (message: string) => void;
};

export function makeToken(): string {
  const g = globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } };
  const bytes = new Uint8Array(16);
  if (g.crypto?.getRandomValues) g.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const GET_TIMEOUT_MS = 5000;

export class HostChannel implements EditorBridge {
  readonly token = makeToken();
  private isReady = false;
  private pending: HostMsg[] = [];
  private waiters = new Map<string, { resolve: (v: { files: Files; active: string }) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private seq = 0;

  constructor(
    private readonly post: (json: string) => void,
    private readonly getInit: () => InitState,
    private handlers: ChannelHandlers = {},
  ) {}

  setHandlers(h: ChannelHandlers) {
    this.handlers = h;
  }

  get ready(): boolean {
    return this.isReady;
  }

  /** Feed a raw message from the editor document. Anything invalid is ignored. */
  receive(raw: unknown): void {
    // A freshly loaded editor document identifies itself with an empty token (also after a reload).
    const hello = parseEditorMessage(raw, '');
    if (hello?.type === 'ready') {
      this.post(encodeHost({ type: 'init', token: this.token, ...this.getInit() }));
      const first = !this.isReady;
      this.isReady = true;
      for (const m of this.pending.splice(0)) this.post(encodeHost(m));
      if (first) this.handlers.onReady?.();
      return;
    }
    if (!this.isReady) return;
    const m: EditorMsg | null = parseEditorMessage(raw, this.token);
    if (!m) return;
    switch (m.type) {
      case 'change':
        this.handlers.onChange?.(m.name, m.content);
        return;
      case 'blocked':
        this.handlers.onBlocked?.(m.chars, m.via);
        return;
      case 'typed':
        this.handlers.onTyped?.(m.n);
        return;
      case 'burst':
        this.handlers.onBurst?.(m.n);
        return;
      case 'shortcut':
        this.handlers.onShortcut?.(m.key);
        return;
      case 'error':
        this.handlers.onError?.(m.message);
        return;
      case 'files': {
        const w = this.waiters.get(m.id);
        if (w) {
          clearTimeout(w.timer);
          this.waiters.delete(m.id);
          w.resolve({ files: m.files, active: m.active });
        }
        return;
      }
      case 'ready':
        return;
    }
  }

  private send(m: HostMsg) {
    if (this.isReady) this.post(encodeHost(m));
    else this.pending.push(m);
  }

  setFiles(files: Files, active?: string) {
    this.send({ type: 'files', files, active: active ?? Object.keys(files).sort()[0] ?? '' });
  }
  getFiles(): Promise<{ files: Files; active: string }> {
    if (!this.isReady) return Promise.reject(new Error('editor_not_ready'));
    const id = `g${++this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(id);
        reject(new Error('editor_timeout'));
      }, GET_TIMEOUT_MS);
      this.waiters.set(id, { resolve, reject, timer });
      this.post(encodeHost({ type: 'get', id }));
    });
  }
  openFile(name: string) {
    this.send({ type: 'open', name });
  }
  addFile(name: string, content = '') {
    this.send({ type: 'addFile', name, content });
  }
  renameFile(from: string, to: string) {
    this.send({ type: 'renameFile', from, to });
  }
  deleteFile(name: string) {
    this.send({ type: 'deleteFile', name });
  }
  setLanguage(mode: string) {
    this.send({ type: 'mode', mode });
  }
  setReadOnly(value: boolean) {
    this.send({ type: 'readOnly', value });
  }
  setFontSize(px: number) {
    this.send({ type: 'fontSize', value: px });
  }
  setPolicy(policy: EditorPolicy) {
    this.send({ type: 'policy', policy });
  }
  setTheme(theme: EditorTheme) {
    this.send({ type: 'theme', theme });
  }
  command(cmd: EditorCommand, text?: string) {
    this.send(text !== undefined ? { type: 'cmd', cmd, text } : { type: 'cmd', cmd });
  }
  focus() {
    this.send({ type: 'cmd', cmd: 'focus' });
  }

  dispose() {
    for (const w of this.waiters.values()) {
      clearTimeout(w.timer);
      w.reject(new Error('editor_closed'));
    }
    this.waiters.clear();
  }
}
