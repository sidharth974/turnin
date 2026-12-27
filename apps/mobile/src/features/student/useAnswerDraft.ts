import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSaveDraft, type MySubmissionRow } from '@/lib/api/submissions';
import { draftStorageKey, parseLocalDraft, resolveDraft } from '@/lib/drafts';
import { errorMessage, isRetryable } from '@/lib/errors';

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'offline' | 'error';

type Payload = { t: string; q: Record<string, unknown> };
const encode = (p: Payload) => JSON.stringify(p);
const decode = (s: string): Payload => {
  try {
    const v = JSON.parse(s) as Partial<Payload>;
    return { t: typeof v.t === 'string' ? v.t : '', q: v.q && typeof v.q === 'object' ? v.q : {} };
  } catch {
    return { t: '', q: {} };
  }
};

/**
 * Autosaving answer draft (typed text and/or quiz answers), safe offline:
 * - every change is written to AsyncStorage (`turnin.draft.<id>`) first, flagged unsynced;
 * - after a debounce it is pushed with `save_draft`, one request in flight at a time, always the latest value;
 * - on failure it keeps retrying (8 s) while the local copy stays authoritative;
 * - on open, a newer unsynced local copy beats the server row (resolveDraft); a remote change is adopted only while
 *   the student has no unsaved edits, so two devices never silently overwrite typing in progress.
 */
export function useAnswerDraft(args: { assignmentId: string; kind: string; serverRow: MySubmissionRow | null | undefined; serverReady: boolean; enabled: boolean; getAttachmentIds?: () => string[] | null; debounceMs?: number }) {
  const { assignmentId, kind, serverRow, serverReady, enabled, getAttachmentIds, debounceMs = 1200 } = args;
  const save = useSaveDraft();
  const [text, setTextState] = useState('');
  const [quiz, setQuizState] = useState<Record<string, unknown>>({});
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const cur = useRef<Payload>({ t: '', q: {} });
  const version = useRef(0); // bumps on every edit
  const syncedVersion = useRef(0);
  const inflight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initFor = useRef<string | null>(null);
  const runRef = useRef<() => Promise<boolean>>(async () => true);
  const lastServerStamp = useRef<string | null>(null);
  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const persist = useCallback(
    (synced: boolean) => {
      void AsyncStorage.setItem(draftStorageKey(assignmentId), JSON.stringify({ text: encode(cur.current), savedAt: Date.now(), synced })).catch(() => {});
    },
    [assignmentId],
  );

  const run = useCallback((): Promise<boolean> => {
    if (inflight.current) return inflight.current;
    const p = (async () => {
      let ok = true;
      while (syncedVersion.current !== version.current && enabledRef.current) {
        const v = version.current;
        const snap = cur.current;
        setStatus('saving');
        try {
          const ids = getAttachmentIds ? getAttachmentIds() : null;
          await save.mutateAsync({
            assignmentId,
            answerText: kind === 'quiz' ? null : snap.t,
            quiz: kind === 'quiz' ? snap.q : null,
            attachmentIds: ids,
          });
          syncedVersion.current = v;
          setSavedAt(Date.now());
          setError(null);
          if (v === version.current) persist(true);
        } catch (e) {
          ok = false;
          setError(errorMessage(e));
          setStatus(isRetryable(e) ? 'offline' : 'error');
          if (isRetryable(e)) {
            if (retry.current) clearTimeout(retry.current);
            retry.current = setTimeout(() => void runRef.current(), 8000);
          }
          break;
        }
      }
      if (ok) setStatus(syncedVersion.current === version.current ? 'saved' : 'dirty');
      return ok;
    })().finally(() => {
      inflight.current = null;
    });
    inflight.current = p;
    return p;
  }, [assignmentId, kind, getAttachmentIds, persist, save]);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  const schedule = useCallback(() => {
    if (!enabledRef.current) return;
    setStatus('dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void run(), debounceMs);
  }, [debounceMs, run]);

  const edit = useCallback(
    (next: Payload) => {
      cur.current = next;
      version.current += 1;
      persist(false);
      schedule();
    },
    [persist, schedule],
  );

  const setText = useCallback(
    (t: string) => {
      setTextState(t);
      edit({ ...cur.current, t });
    },
    [edit],
  );
  const setAnswer = useCallback(
    (qid: string, value: unknown) => {
      const q = { ...cur.current.q };
      if (value == null) delete q[qid];
      else q[qid] = value;
      setQuizState(q);
      edit({ ...cur.current, q });
    },
    [edit],
  );
  /** Call after attachments changed so the new id list is persisted. */
  const touch = useCallback(() => {
    version.current += 1;
    schedule();
  }, [schedule]);

  /** Save right now (before submitting). Resolves true when the server has the latest content. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    if (syncedVersion.current === version.current && !inflight.current) return true;
    const ok = await run();
    return ok && syncedVersion.current === version.current;
  }, [run]);

  // Initial load: merge server row with a local unsynced copy.
  useEffect(() => {
    if (!serverReady || initFor.current === assignmentId) return;
    initFor.current = assignmentId;
    let alive = true;
    void AsyncStorage.getItem(draftStorageKey(assignmentId)).then((raw) => {
      if (!alive) return;
      const server = serverRow ? { text: encode({ t: serverRow.answer_text ?? '', q: (serverRow.quiz_answers as Record<string, unknown> | null) ?? {} }), updatedAt: new Date(serverRow.updated_at).getTime() } : null;
      const r = resolveDraft(server, parseLocalDraft(raw));
      const p = r.source === 'empty' ? { t: '', q: {} } : decode(r.text);
      cur.current = p;
      setTextState(p.t);
      setQuizState(p.q);
      lastServerStamp.current = serverRow?.updated_at ?? null;
      setReady(true);
      if (r.needsSync && enabledRef.current) {
        version.current += 1;
        schedule();
      }
    });
    return () => {
      alive = false;
    };
  }, [assignmentId, serverReady, serverRow, schedule]);

  // Remote change (another device / returned) while nothing is pending: adopt it.
  useEffect(() => {
    if (!ready || !serverRow || serverRow.updated_at === lastServerStamp.current) return;
    lastServerStamp.current = serverRow.updated_at;
    if (syncedVersion.current !== version.current || inflight.current) return;
    const p: Payload = { t: serverRow.answer_text ?? '', q: (serverRow.quiz_answers as Record<string, unknown> | null) ?? {} };
    if (encode(p) === encode(cur.current)) return;
    cur.current = p;
    setTextState(p.t);
    setQuizState(p.q);
    persist(true);
  }, [serverRow, ready, persist]);

  // Flush on unmount and when the tab/app goes away.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (retry.current) clearTimeout(retry.current);
      if (syncedVersion.current !== version.current && enabledRef.current) void run();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return { text, setText, quiz, setAnswer, status, savedAt, error, ready, flush, touch };
}
