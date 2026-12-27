import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { rpc } from '@/lib/api/core';
import { classifyChange } from '@/lib/telemetry';

type Ev = { t: number; type: 'paste_blocked' | 'blur' | 'focus'; n: number };

/**
 * Written-answer editor telemetry (docs/ARCHITECTURE.md "Editor telemetry"): starts an editor session, reports
 * paste attempts (blocked), time away from the editor and typed characters, and saves revisions every 20 s.
 * Best effort: telemetry failures never interrupt typing. Returns `onChange(prev, next)` which yields the text to keep
 * (a pasted block is rejected) plus `attach(node)` for web paste/drop interception.
 */
export function useEditorTelemetry(args: { assignmentId: string; enabled: boolean; getText: () => string }) {
  const { assignmentId, enabled, getText } = args;
  const session = useRef<string | null>(null);
  const typed = useRef(0);
  const blocked = useRef(0);
  const events = useRef<Ev[]>([]);
  const dirty = useRef(false);
  const blurAt = useRef<number | null>(null);
  const getTextRef = useRef(getText);
  useEffect(() => {
    getTextRef.current = getText;
  }, [getText]);

  const sendEvents = useCallback(async () => {
    if (!session.current || events.current.length === 0) return;
    const batch = events.current.splice(0, 200);
    try {
      await rpc('log_editor_events', { p_session: session.current, p_events: batch });
    } catch {
      // drop: telemetry is best effort
    }
  }, []);

  const saveRevision = useCallback(async () => {
    if (!session.current || !dirty.current) return;
    const t = typed.current;
    const b = blocked.current;
    typed.current = 0;
    blocked.current = 0;
    dirty.current = false;
    try {
      await rpc('save_revision', { p_session: session.current, p_content: { text: getTextRef.current() }, p_typed_chars: t, p_blocked_paste_chars: b });
    } catch {
      typed.current += t;
      blocked.current += b;
      dirty.current = true;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    rpc<string>('start_editor_session', { p_assignment: assignmentId })
      .then((id) => {
        if (alive) session.current = id;
      })
      .catch(() => {});
    const timer = setInterval(() => {
      void sendEvents();
      void saveRevision();
    }, 20_000);
    return () => {
      alive = false;
      clearInterval(timer);
      void sendEvents().then(saveRevision);
    };
  }, [assignmentId, enabled, sendEvents, saveRevision]);

  // The student leaving the app / tab counts as time away from the editor.
  useEffect(() => {
    if (!enabled) return;
    const away = () => {
      if (blurAt.current == null) blurAt.current = Date.now();
    };
    const back = () => {
      if (blurAt.current != null) {
        const secs = Math.round((Date.now() - blurAt.current) / 1000);
        blurAt.current = null;
        if (secs >= 3) events.current.push({ t: Date.now(), type: 'blur', n: secs });
      }
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const h = () => (document.visibilityState === 'hidden' ? away() : back());
      document.addEventListener('visibilitychange', h);
      return () => document.removeEventListener('visibilitychange', h);
    }
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? back() : away()));
    return () => sub.remove();
  }, [enabled]);

  const blockPaste = useCallback((chars: number) => {
    blocked.current += chars;
    dirty.current = true;
    events.current.push({ t: Date.now(), type: 'paste_blocked', n: chars });
  }, []);

  const onChange = useCallback(
    (prev: string, next: string): { text: string; blocked: boolean } => {
      const c = classifyChange(prev, next);
      if (c.blocked > 0) blockPaste(c.blocked);
      if (c.typed > 0) {
        typed.current += c.typed;
        dirty.current = true;
      } else if (c.accepted !== prev) dirty.current = true;
      return { text: c.accepted, blocked: c.blocked > 0 };
    },
    [blockPaste],
  );

  /** Web: stop paste and drop into the textarea (clipboard length is still reported). */
  const attach = useCallback(
    (node: unknown, onBlocked?: () => void) => {
      if (Platform.OS !== 'web' || !node || typeof (node as HTMLElement).addEventListener !== 'function') return;
      const el = node as HTMLElement;
      const stop = (e: Event) => {
        e.preventDefault();
        const data = (e as ClipboardEvent).clipboardData ?? (e as DragEvent).dataTransfer;
        blockPaste(Math.max(1, (data?.getData('text') ?? '').length));
        onBlocked?.();
      };
      el.addEventListener('paste', stop);
      el.addEventListener('drop', stop);
    },
    [blockPaste],
  );

  const onFocus = useCallback(() => {
    if (blurAt.current != null) {
      const secs = Math.round((Date.now() - blurAt.current) / 1000);
      blurAt.current = null;
      if (secs >= 3) events.current.push({ t: Date.now(), type: 'blur', n: secs });
    }
  }, []);
  const onBlur = useCallback(() => {
    blurAt.current = Date.now();
  }, []);

  return { onChange, attach, onFocus, onBlur, flush: async () => { await sendEvents(); await saveRevision(); } };
}
