import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLatest } from './use-latest';
import { AppState, Platform } from 'react-native';

import { telemetryTransport } from '@/lib/api/codelab';
import type { RevisionContent } from '@/types/db';

import { TelemetryCore, type TelemetryStats, type TelemetryStorage } from './telemetry-core';

const storage: TelemetryStorage = {
  get: (k) => AsyncStorage.getItem(k),
  set: (k, v) => AsyncStorage.setItem(k, v),
  remove: (k) => AsyncStorage.removeItem(k),
};

export type EditorTelemetry = {
  /** Count characters typed by keystrokes (call with the increment). */
  recordTyped: (n: number) => void;
  /** A paste/drop/bulk insertion of `chars` characters was rejected. */
  recordBlocked: (chars: number) => void;
  recordBurst: (chars: number) => void;
  /** A code run / test / submit happened: logs `run` and takes a forced revision snapshot. */
  recordRun: () => void;
  /** Take a revision snapshot now (run, submit, blur, unload). */
  snapshotNow: () => void;
  /** Deliver everything queued (awaits the network). Never throws. */
  flush: () => Promise<void>;
  stats: TelemetryStats;
};

/**
 * Editor telemetry for one assignment (code or written): session start, event batching with retry and offline
 * queue, periodic revision snapshots (every ~20 s of activity), focus-loss durations and flush on background/unload.
 * `getContent` must return the CURRENT content: `{ files }` for code, `{ text }` for written answers.
 */
export function useEditorTelemetry(assignmentId: string | undefined, opts: { enabled?: boolean; getContent?: () => RevisionContent | null } = {}): EditorTelemetry {
  const { enabled = true } = opts;
  const getContentRef = useLatest(opts.getContent);
  const [stats, setStats] = useState<TelemetryStats>({ typed: 0, blocked: 0, pasteAttempts: 0, blurCount: 0, blurSeconds: 0, queued: 0, lastError: null });
  const coreRef = useRef<TelemetryCore | null>(null);
  const statTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshStats = useCallback(() => {
    if (statTimer.current) return;
    statTimer.current = setTimeout(() => {
      statTimer.current = null;
      if (coreRef.current) setStats(coreRef.current.stats());
    }, 400);
  }, []);

  useEffect(() => {
    if (!enabled || !assignmentId) return;
    const core = new TelemetryCore({ assignmentId, transport: telemetryTransport, storage });
    coreRef.current = core;
    void core.restore().then(() => core.flush());
    core.setFocused('app', AppState.currentState === 'active');
    core.setFocused('window', true);

    const snap = (force: boolean) => {
      const c = getContentRef.current?.();
      if (c) core.snapshot(c, force);
    };

    const appSub = AppState.addEventListener('change', (s) => {
      const active = s === 'active';
      core.setFocused('app', active);
      if (!active) {
        snap(true);
        void core.flush();
      }
      refreshStats();
    });

    const cleanups: (() => void)[] = [() => appSub.remove()];
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
      let t: ReturnType<typeof setTimeout> | null = null;
      // Focus moving into our own iframe also blurs the window: ask the document whether it still has focus.
      const check = () => {
        if (t) clearTimeout(t);
        t = setTimeout(() => {
          core.setFocused('window', document.visibilityState !== 'hidden' && document.hasFocus());
          refreshStats();
        }, 150);
      };
      const hide = () => {
        if (document.visibilityState === 'hidden') {
          snap(true);
          void core.flush();
        }
        check();
      };
      const unload = () => {
        snap(true);
        void core.flush();
      };
      window.addEventListener('blur', check);
      window.addEventListener('focus', check);
      document.addEventListener('visibilitychange', hide);
      window.addEventListener('pagehide', unload);
      window.addEventListener('online', unload);
      cleanups.push(() => {
        if (t) clearTimeout(t);
        window.removeEventListener('blur', check);
        window.removeEventListener('focus', check);
        document.removeEventListener('visibilitychange', hide);
        window.removeEventListener('pagehide', unload);
        window.removeEventListener('online', unload);
      });
    }

    const timer = setInterval(() => {
      core.tick(() => getContentRef.current?.() ?? null);
      refreshStats();
    }, 5000);

    return () => {
      clearInterval(timer);
      cleanups.forEach((f) => f());
      snap(true);
      void core.flush().finally(() => core.dispose());
      coreRef.current = null;
      if (statTimer.current) clearTimeout(statTimer.current);
      statTimer.current = null;
    };
  }, [assignmentId, enabled, refreshStats, getContentRef]);

  const api = useMemo(
    () => ({
      recordTyped: (n: number) => {
        coreRef.current?.addTyped(n);
        refreshStats();
      },
      recordBlocked: (chars: number) => {
        coreRef.current?.addBlocked(chars);
        refreshStats();
      },
      recordBurst: (chars: number) => coreRef.current?.addKeyBurst(chars),
      recordRun: () => {
        const core = coreRef.current;
        if (!core) return;
        core.addRun();
        const c = getContentRef.current?.();
        if (c) core.snapshot(c, true);
        void core.flush();
      },
      snapshotNow: () => {
        const c = getContentRef.current?.();
        if (c && coreRef.current) coreRef.current.snapshot(c, true);
      },
      flush: async () => {
        await coreRef.current?.flush();
      },
    }),
    [refreshStats, getContentRef],
  );
  return useMemo<EditorTelemetry>(() => ({ ...api, stats }), [api, stats]);
}
