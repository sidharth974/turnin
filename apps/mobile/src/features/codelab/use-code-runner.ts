import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { runCode, submitCode, testCode, type Files, type RunResponse, type SubmitResponse, type TestResponse } from '@/lib/api/codelab';
import { errorCode, errorMessage } from '@/lib/errors';

import { MAX_CODE_BYTES, totalBytes } from './languages';

export type RunnerBusy = 'run' | 'test' | 'submit' | null;

export type RunnerProblem = { message: string; code: string | null };

/** Validates files before sending them to the runner; returns a user-facing problem or null. */
export function checkFilesForRun(files: Files): string | null {
  const names = Object.keys(files);
  if (names.length === 0) return 'Add some code before running.';
  if (names.every((n) => files[n]!.trim() === '')) return 'Your files are empty. Write some code first.';
  if (totalBytes(files) > MAX_CODE_BYTES) return 'Your code is larger than 256 KB, which is more than can be run.';
  return null;
}

/**
 * Runs code through `turnin-code` and keeps the latest results of each action. `collect` returns the CURRENT files
 * from the editor. All failures are turned into a `problem` (stable code + human message), never thrown.
 */
export function useCodeRunner(opts: { assignmentId: string; language: string; collect: () => Promise<Files> }) {
  const { assignmentId, language, collect } = opts;
  const qc = useQueryClient();
  const [busy, setBusy] = useState<RunnerBusy>(null);
  const [run, setRun] = useState<RunResponse | null>(null);
  const [test, setTest] = useState<TestResponse | null>(null);
  const [submitted, setSubmitted] = useState<SubmitResponse | null>(null);
  const [problem, setProblem] = useState<RunnerProblem | null>(null);

  const refresh = useCallback(() => void qc.invalidateQueries({ queryKey: ['code-runs', assignmentId] }), [qc, assignmentId]);

  const exec = useCallback(
    async <T,>(kind: Exclude<RunnerBusy, null>, call: (files: Files) => Promise<T>, onOk: (r: T) => void): Promise<T | null> => {
      if (busy) return null;
      setProblem(null);
      const files = await collect();
      const bad = checkFilesForRun(files);
      if (bad) {
        setProblem({ message: bad, code: 'files_empty' });
        return null;
      }
      setBusy(kind);
      try {
        const res = await call(files);
        onOk(res);
        return res;
      } catch (e) {
        setProblem({ message: errorMessage(e), code: errorCode(e) });
        return null;
      } finally {
        setBusy(null);
        refresh();
      }
    },
    [busy, collect, refresh],
  );

  const doRun = useCallback((stdin: string) => exec('run', (files) => runCode({ assignmentId, language, files, stdin }), setRun), [exec, assignmentId, language]);
  const doTest = useCallback(() => exec('test', (files) => testCode({ assignmentId, language, files }), setTest), [exec, assignmentId, language]);
  const doSubmit = useCallback(() => exec('submit', (files) => submitCode({ assignmentId, language, files }), setSubmitted), [exec, assignmentId, language]);

  return { busy, run, test, submitted, problem, setProblem, setTest, doRun, doTest, doSubmit, clearSubmitted: () => setSubmitted(null) };
}
