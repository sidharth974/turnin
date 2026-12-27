import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readOne, readRows, rpc, view } from '@/lib/api/core';
import type { RegradeWindowsRow, RegradesRow } from '@/types/db';
import { keys, useRealtimeInvalidate } from '@/lib/query';

/** `turnin.v_regrades`. `student_name` is filled for professors. */
export type RegradeRow = RegradesRow;

export const regradeKeys = {
  all: ['regrades'] as const,
  list: ['regrades', 'list'] as const,
  forSubmission: (submissionId: string) => ['regrades', 'submission', submissionId] as const,
  context: (submissionId: string, role: string) => ['regrades', 'context', submissionId, role] as const,
};

/** Every regrade request visible to the viewer: a student's own history, or a professor's queue across their courses. */
export function useRegrades() {
  useRealtimeInvalidate('regrade_requests', [regradeKeys.all]);
  return useQuery({
    queryKey: regradeKeys.list,
    queryFn: () => readRows<RegradeRow>(view('v_regrades').order('created_at', { ascending: false }).limit(300)),
  });
}

/** Requests for one submission (newest first). */
export function useSubmissionRegrades(submissionId: string | undefined) {
  useRealtimeInvalidate('regrade_requests', [regradeKeys.all], { enabled: !!submissionId });
  return useQuery({
    queryKey: regradeKeys.forSubmission(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: () => readRows<RegradeRow>(view('v_regrades').eq('submission_id', submissionId!).order('created_at', { ascending: false })),
  });
}

/** Grading context for a submission: what the student scored, what feedback they got, which rubric applied. */
export type RegradeContext = {
  submission: {
    id: string;
    assignment_id: string;
    course_id: string;
    answer_text: string | null;
    score: number | null;
    feedback: string | null;
    rubric_scores: unknown;
    grade_published_at: string | null;
    student_name: string | null;
    roll_no: string | null;
  };
  assignment: { id: string; title: string; kind: string; points: number | null; rubric: { id: string; label: string; points: number }[] | null; course_code: string | null; course_title: string | null } | null;
  windowDays: number | null;
};

type SubmissionLike = Omit<RegradeContext['submission'], 'student_name' | 'roll_no'> & { student_name?: string | null; roll_no?: string | null };

/** Reads `v_my_submissions` (student) or `v_submissions` (professor), the assignment and the course regrade window. */
export function useRegradeContext(submissionId: string | undefined, role: 'student' | 'professor') {
  return useQuery({
    queryKey: regradeKeys.context(submissionId ?? 'none', role),
    enabled: !!submissionId,
    queryFn: async (): Promise<RegradeContext | null> => {
      const sub = await readOne<SubmissionLike>(view(role === 'student' ? 'v_my_submissions' : 'v_submissions').eq('id', submissionId!).limit(1));
      if (!sub) return null;
      const assignment = await readOne<{ id: string; title: string; kind: string; points: number | null; rubric: { id: string; label: string; points: number }[] | null; course_code: string | null; course_title: string | null }>(view('v_assignments').eq('id', sub.assignment_id).limit(1));
      const course = await readOne<{ regrade_window_days: number }>(view('v_courses').eq('id', sub.course_id).limit(1));
      return {
        submission: { ...sub, student_name: sub.student_name ?? null, roll_no: sub.roll_no ?? null },
        assignment,
        windowDays: course?.regrade_window_days ?? null,
      };
    },
  });
}

/** `v_regrade_windows`: server-computed window end and whether a request can be made now. */
export type RegradeWindow = RegradeWindowsRow;
export function useRegradeWindow(submissionId: string | undefined) {
  return useQuery({
    queryKey: ['regrades', 'window', submissionId ?? 'none'] as const,
    enabled: !!submissionId,
    queryFn: () => readOne<RegradeWindowsRow>(view('v_regrade_windows').eq('submission_id', submissionId!).limit(1)),
  });
}

export function useRequestRegrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { submissionId: string; reason: string }) => rpc<string>('request_regrade', { p_submission: v.submissionId, p_reason: v.reason.trim() }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: regradeKeys.all }),
  });
}

export function useWithdrawRegrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => rpc<void>('withdraw_regrade', { p_request: requestId }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: regradeKeys.all }),
  });
}

export function useDecideRegrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { requestId: string; decision: 'accept' | 'reject'; response: string; newScore: number | null }) =>
      rpc<void>('decide_regrade', { p_request: v.requestId, p_decision: v.decision === 'accept' ? 'accepted' : 'rejected', p_response: v.response.trim(), p_new_score: v.newScore }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: regradeKeys.all });
      void qc.invalidateQueries({ queryKey: ['submissions'] });
      void qc.invalidateQueries({ queryKey: keys.notifications });
    },
  });
}

/** Resolve a `regrade` notification ref (its id is the request id) to the submission the regrade screen needs. */
export async function submissionForRegrade(requestId: string): Promise<string | null> {
  const row = await readOne<Pick<RegradesRow, 'submission_id'>>(view('v_regrades').eq('id', requestId).limit(1));
  return row?.submission_id ?? null;
}
