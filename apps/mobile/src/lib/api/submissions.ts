import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readOne, readRows, rpc, view } from '@/lib/api/core';
import type { AttachmentRef } from '@/lib/api/files';
import { assignmentKeys } from '@/lib/api/assignments';
import type { RubricScore } from '@/lib/grading';
import { keys, useRealtimeInvalidate } from '@/lib/query';
import type { MyStatus } from '@/lib/status';

export type CodePayload = { language: string; files: Record<string, string> };

/** `v_my_submissions` row. `score`, `feedback`, `rubric_scores` are null until the professor publishes. */
export type MySubmissionRow = {
  id: string;
  assignment_id: string;
  course_id: string;
  status: 'draft' | 'submitted' | 'graded' | 'returned';
  my_status: MyStatus;
  answer_text: string | null;
  code: CodePayload | null;
  quiz_answers: Record<string, unknown> | null;
  attachments: AttachmentRef[] | null;
  version: number;
  submitted_at: string | null;
  is_late: boolean;
  receipt_hash: string | null;
  auto_score: number | null;
  score: number | null;
  feedback: string | null;
  rubric_scores: unknown;
  grade_published_at: string | null;
  returned_note: string | null;
  updated_at: string;
  penalty_pct?: number | null;
  late_days?: number | null;
  excused?: boolean;
  reopened_until?: string | null;
};

export type SubmissionRisk = 'low' | 'medium' | 'high';

/** `v_submissions` row (professors / TAs). Scores are always visible here. */
export type SubmissionRow = Omit<MySubmissionRow, 'my_status'> & {
  my_status: MyStatus;
  student_id: string;
  student_name: string;
  roll_no: string | null;
  unexplained_chars: number;
  paste_blocked: number;
  similarity_max: number | null;
  risk: SubmissionRisk;
  flags: { late?: boolean; late_days?: number; penalty_pct?: number; reasons?: string[]; excused?: boolean; case_open?: boolean } | null;
};

export type SubmissionVersionRow = {
  submission_id: string;
  version: number;
  submitted_at: string;
  content_hash: string;
  receipt_hash: string;
  snapshot: { answer_text?: string | null; code?: CodePayload | null; quiz_answers?: Record<string, unknown> | null; [k: string]: unknown } | null;
};

export type SubmitResult = { submission_id: string; version: number; submitted_at: string; is_late: boolean; receipt_hash: string; auto_score: number | null };

export const submissionKeys = {
  all: ['submissions'] as const,
  mineAll: ['submissions', 'mine'] as const,
  mine: (assignmentId: string) => ['submissions', 'mine', assignmentId] as const,
  mineById: (id: string) => ['submissions', 'mine-id', id] as const,
  list: (assignmentId: string) => ['submissions', 'list', assignmentId] as const,
  one: (id: string) => ['submissions', 'one', id] as const,
  versions: (id: string) => ['submissions', 'versions', id] as const,
};

/** My submission for an assignment (null when I have not started). */
export function useMySubmission(assignmentId: string | undefined) {
  useRealtimeInvalidate('submissions', [submissionKeys.mine(assignmentId ?? 'none')], { filter: `assignment_id=eq.${assignmentId}`, enabled: !!assignmentId });
  return useQuery({
    queryKey: submissionKeys.mine(assignmentId ?? 'none'),
    enabled: !!assignmentId,
    queryFn: () => readOne<MySubmissionRow>(view('v_my_submissions').eq('assignment_id', assignmentId!).limit(1)),
  });
}

export function useMySubmissionById(id: string | undefined) {
  return useQuery({
    queryKey: submissionKeys.mineById(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readOne<MySubmissionRow>(view('v_my_submissions').eq('id', id!).limit(1)),
  });
}

/** All my submissions (home: status per assignment, history). */
export function useMySubmissions() {
  return useQuery({ queryKey: submissionKeys.mineAll, queryFn: () => readRows<MySubmissionRow>(view('v_my_submissions').order('updated_at', { ascending: false })) });
}

/** Submitted work for an assignment (professor). */
export function useSubmissions(assignmentId: string | undefined) {
  useRealtimeInvalidate('submissions', [submissionKeys.list(assignmentId ?? 'none')], { filter: `assignment_id=eq.${assignmentId}`, enabled: !!assignmentId });
  return useQuery({
    queryKey: submissionKeys.list(assignmentId ?? 'none'),
    enabled: !!assignmentId,
    queryFn: () => readRows<SubmissionRow>(view('v_submissions').eq('assignment_id', assignmentId!).order('submitted_at', { ascending: false })),
  });
}

export function useSubmission(id: string | undefined) {
  return useQuery({
    queryKey: submissionKeys.one(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readOne<SubmissionRow>(view('v_submissions').eq('id', id!).limit(1)),
  });
}

export function useSubmissionVersions(submissionId: string | undefined) {
  return useQuery({
    queryKey: submissionKeys.versions(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: () => readRows<SubmissionVersionRow>(view('v_submission_versions').eq('submission_id', submissionId!).order('version', { ascending: false })),
  });
}

function useAfterSubmissionChange() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: submissionKeys.all });
    void qc.invalidateQueries({ queryKey: assignmentKeys.all });
    void qc.invalidateQueries({ queryKey: keys.agenda });
    void qc.invalidateQueries({ queryKey: keys.myStats });
    void qc.invalidateQueries({ queryKey: ['course-progress'] });
  };
}

export type SaveDraftInput = { assignmentId: string; answerText?: string | null; code?: CodePayload | null; quiz?: Record<string, unknown> | null; attachmentIds?: string[] | null };

/** `save_draft`. Only the fields you pass are changed server-side (null leaves a field untouched). */
export function useSaveDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: SaveDraftInput) =>
      rpc<MySubmissionRow>('save_draft', {
        p_assignment: i.assignmentId,
        p_answer_text: i.answerText ?? null,
        p_code: i.code ?? null,
        p_quiz: i.quiz ?? null,
        p_attachment_ids: i.attachmentIds ?? null,
      }),
    onSuccess: (row, i) => {
      qc.setQueryData(submissionKeys.mine(i.assignmentId), row);
    },
  });
}

export function useSubmitAssignment() {
  const after = useAfterSubmissionChange();
  return useMutation({ mutationFn: (assignmentId: string) => rpc<SubmitResult>('submit', { p_assignment: assignmentId }), onSuccess: after });
}

export function useUnsubmit() {
  const after = useAfterSubmissionChange();
  return useMutation({ mutationFn: (assignmentId: string) => rpc('unsubmit', { p_assignment: assignmentId }), onSuccess: after });
}

export type GradeInput = { submissionId: string; score: number; feedback: string | null; rubricScores: RubricScore[] | null; publish: boolean };

export function useGradeSubmission() {
  const after = useAfterSubmissionChange();
  return useMutation({
    mutationFn: (i: GradeInput) => rpc('grade_submission', { p_submission: i.submissionId, p_score: i.score, p_feedback: i.feedback, p_rubric_scores: i.rubricScores, p_publish: i.publish }),
    onSuccess: after,
  });
}

export function useReturnSubmission() {
  const after = useAfterSubmissionChange();
  return useMutation({ mutationFn: (i: { submissionId: string; note: string | null }) => rpc('return_submission', { p_submission: i.submissionId, p_note: i.note }), onSuccess: after });
}

export function usePublishGrades() {
  const after = useAfterSubmissionChange();
  return useMutation({ mutationFn: (assignmentId: string) => rpc<number>('publish_grades', { p_assignment: assignmentId }), onSuccess: after });
}

export function useExcuseStudent() {
  const after = useAfterSubmissionChange();
  return useMutation({ mutationFn: (i: { assignmentId: string; studentId: string; excused: boolean }) => rpc('excuse_student', { p_assignment: i.assignmentId, p_student: i.studentId, p_excused: i.excused }), onSuccess: after });
}

export type MyCaseRow = { id: string; assignment_id: string; assignment_title: string; status: string; professor_note: string | null; my_response: string | null; created_at: string; outcome?: string | null };

/** Integrity cases opened against me for an assignment (never reveals other students). */
export function useMyCases(assignmentId: string | undefined) {
  return useQuery({
    queryKey: ['my-cases', assignmentId ?? 'none'],
    enabled: !!assignmentId,
    queryFn: () => readRows<MyCaseRow>(view('v_my_cases').eq('assignment_id', assignmentId!).order('created_at', { ascending: false })),
  });
}
