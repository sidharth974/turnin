/**
 * Code lab API: languages, code runs through the `turnin-code` edge function, run history and the editor
 * telemetry RPCs (`start_editor_session`, `log_editor_events`, `save_revision`). Row types come from `@/types/db`.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { invokeFn, readRows, rpc, view } from '@/lib/api/core';
import { keys } from '@/lib/query';
import type { TelemetryTransport } from '@/features/codelab/telemetry-core';
import type {
  AssignmentsRow,
  CodePayload,
  CodeRunsRow,
  LanguagesRow,
  LogEditorEvent,
  MySubmissionsRow,
  RevisionContent,
  RunStatus,
  SubmitResult,
} from '@/types/db';

export type { AssignmentsRow as AssignmentRow, MySubmissionsRow as MySubmissionRow, CodeRunsRow, LanguagesRow, SubmitResult };

export type Files = Record<string, string>;

/** Per-test record returned by `turnin-code` (hidden tests are reduced to `{ id, is_hidden: true }` for students). */
export type TestResultView = {
  id: string;
  name?: string;
  is_hidden?: boolean;
  passed?: boolean;
  status?: RunStatus;
  points?: number;
  earned?: number;
  time_ms?: number;
  memory_kb?: number | null;
  stdin?: string;
  expected_stdout?: string;
  stdout?: string;
  stderr?: string;
};

export type RunResponse = {
  action: 'run';
  status: RunStatus;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  time_ms: number;
  memory_kb: number | null;
  compile_output: string;
  truncated?: boolean;
};

export type TestResponse = {
  action: 'test';
  run_id: string | null;
  status: RunStatus;
  passed: number;
  total: number;
  score: number;
  max_score: number;
  compile_output: string;
  results: TestResultView[];
};

export type SubmitResponse = {
  action: 'submit';
  run_id: string | null;
  status: RunStatus;
  compile_output: string;
  passed: number;
  total: number;
  hidden_tests: number;
  results: TestResultView[];
  submission: SubmitResult;
};

export type CodeRequest = { assignmentId: string; language: string; files: Files; stdin?: string };

export const codelabKeys = {
  languages: keys.languages,
  runs: (assignmentId: string, studentId?: string | null) => ['code-runs', assignmentId, studentId ?? 'me'] as const,
};

export const runCode = (r: CodeRequest) =>
  invokeFn<RunResponse>('turnin-code', { action: 'run', assignment_id: r.assignmentId, language: r.language, files: r.files, stdin: r.stdin ?? '' });
export const testCode = (r: CodeRequest) => invokeFn<TestResponse>('turnin-code', { action: 'test', assignment_id: r.assignmentId, language: r.language, files: r.files });
export const submitCode = (r: CodeRequest) => invokeFn<SubmitResponse>('turnin-code', { action: 'submit', assignment_id: r.assignmentId, language: r.language, files: r.files });

/** Enabled languages (`v_languages`). */
export function useLanguages() {
  return useQuery({
    queryKey: codelabKeys.languages,
    staleTime: 10 * 60_000,
    queryFn: () => readRows<LanguagesRow>(view('v_languages').order('label', { ascending: true })),
  });
}

/** Recent runs of an assignment (own runs for students; professors can pass `studentId`). */
export function useCodeRuns(assignmentId: string | undefined, opts: { studentId?: string | null; limit?: number } = {}) {
  return useQuery({
    queryKey: codelabKeys.runs(assignmentId ?? 'none', opts.studentId),
    enabled: !!assignmentId,
    queryFn: () => {
      let q = view('v_code_runs').eq('assignment_id', assignmentId!);
      if (opts.studentId) q = q.eq('student_id', opts.studentId);
      return readRows<CodeRunsRow>(q.order('created_at', { ascending: false }).limit(opts.limit ?? 30));
    },
  });
}

/** Debounced draft autosave target: stores the code in the student's draft (`save_draft`). */
export function useSaveCodeDraft() {
  return useMutation({
    mutationFn: (v: { assignmentId: string; code: CodePayload }) => rpc<MySubmissionsRow>('save_draft', { p_assignment: v.assignmentId, p_answer_text: null, p_code: v.code, p_quiz: null, p_attachment_ids: null }),
  });
}

/** Invalidate run history and submission state after a run/test/submit. */
export function useRefreshAfterRun() {
  const qc = useQueryClient();
  return (assignmentId: string) => {
    void qc.invalidateQueries({ queryKey: ['code-runs', assignmentId] });
  };
}

// -------------------------------------------------------------------------------------------- telemetry transport
export const telemetryTransport: TelemetryTransport = {
  start: (assignmentId) => rpc<string>('start_editor_session', { p_assignment: assignmentId }),
  log: (session, events: LogEditorEvent[]) => rpc<null>('log_editor_events', { p_session: session, p_events: events }).then(() => undefined),
  revision: (session, content: RevisionContent, typed, blocked) =>
    rpc<null>('save_revision', { p_session: session, p_content: content, p_typed_chars: Math.max(0, Math.floor(typed)), p_blocked_paste_chars: Math.max(0, Math.floor(blocked)) }).then(() => undefined),
};
