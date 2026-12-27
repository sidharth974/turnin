import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readOne, readRows, rpc, view } from '@/lib/api/core';
import type { DoubtRepliesRow, DoubtsRow } from '@/types/db';
import type { DoubtStatus, DoubtVisibility } from '@/lib/doubts';
import { keys, useRealtimeInvalidate } from '@/lib/query';

/** `turnin.v_doubts`. `author_id` is null and `author_name` is "Anonymous" when hidden from the viewer. */
export type DoubtRow = DoubtsRow;
/** `turnin.v_doubt_replies`. */
export type DoubtReplyRow = DoubtRepliesRow;

/** Minimal assignment shape for the filter sheet / ask form (read from `v_assignments`). */
export type AssignmentOption = { id: string; course_id: string; title: string; kind: string; status: string };

export const doubtKeys = {
  all: ['doubts'] as const,
  list: (courseId: string | null, assignmentId: string | null) => ['doubts', 'list', courseId ?? 'all', assignmentId ?? 'all'] as const,
  one: (id: string) => ['doubts', 'one', id] as const,
  replies: (id: string) => ['doubts', 'replies', id] as const,
  similar: (courseId: string, text: string) => ['doubts', 'similar', courseId, text] as const,
  assignments: (courseId: string) => ['doubts', 'assignments', courseId] as const,
};

/** Doubts the viewer may read, newest first. Scope by course and/or assignment; no scope = everything (all courses). */
export function useDoubts(scope: { courseId?: string | null; assignmentId?: string | null } = {}) {
  const courseId = scope.courseId ?? null;
  const assignmentId = scope.assignmentId ?? null;
  // `doubts`/`doubt_replies` are not published (anonymity); the identity-free `doubt_events` feed triggers a refetch of the views.
  useRealtimeInvalidate('doubt_events', [doubtKeys.all, keys.myStats], { filter: courseId ? `course_id=eq.${courseId}` : undefined });
  return useQuery({
    queryKey: doubtKeys.list(courseId, assignmentId),
    queryFn: () => {
      let q = view('v_doubts').order('created_at', { ascending: false }).limit(300);
      if (courseId) q = q.eq('course_id', courseId);
      if (assignmentId) q = q.eq('assignment_id', assignmentId);
      return readRows<DoubtRow>(q);
    },
  });
}

export function useDoubt(id: string | undefined) {
  useRealtimeInvalidate('doubt_events', [doubtKeys.one(id ?? 'none')], { filter: id ? `doubt_id=eq.${id}` : undefined, enabled: !!id });
  return useQuery({
    queryKey: doubtKeys.one(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readOne<DoubtRow>(view('v_doubts').eq('id', id!).limit(1)),
  });
}

export function useDoubtReplies(doubtId: string | undefined) {
  useRealtimeInvalidate('doubt_events', [doubtKeys.replies(doubtId ?? 'none'), doubtKeys.one(doubtId ?? 'none')], { filter: doubtId ? `doubt_id=eq.${doubtId}` : undefined, enabled: !!doubtId });
  return useQuery({
    queryKey: doubtKeys.replies(doubtId ?? 'none'),
    enabled: !!doubtId,
    queryFn: () => readRows<DoubtReplyRow>(view('v_doubt_replies').eq('doubt_id', doubtId!).order('created_at', { ascending: true })),
  });
}

/** Assignments of a course for pickers/filters (`v_assignments`, whatever the viewer may see). */
export function useAssignmentOptions(courseId: string | null | undefined) {
  return useQuery({
    queryKey: doubtKeys.assignments(courseId ?? 'none'),
    enabled: !!courseId,
    staleTime: 60_000,
    queryFn: async () => {
      const rows = await readRows<AssignmentOption>(view('v_assignments').eq('course_id', courseId!).order('due_at', { ascending: false }));
      return rows.map((r) => ({ id: r.id, course_id: r.course_id, title: r.title, kind: r.kind, status: r.status }));
    },
  });
}

/**
 * Duplicate suggestions via `similar_doubts` (top 5, trigram). Pass the debounced text (see `useDebounced`); `null`
 * disables the query. Failures are silent: suggestions are a nicety, never a blocker.
 */
export function useSimilarDoubts(courseId: string | null | undefined, text: string | null) {
  return useQuery({
    queryKey: doubtKeys.similar(courseId ?? 'none', text ?? ''),
    enabled: !!courseId && !!text,
    staleTime: 60_000,
    retry: false,
    queryFn: () => rpc<DoubtRow[]>('similar_doubts', { p_course: courseId, p_text: text }),
  });
}

export type AskDoubtInput = {
  courseId: string;
  assignmentId: string | null;
  questionRef: string | null;
  title: string;
  body: string;
  visibility: DoubtVisibility;
  anonymous: boolean;
  attachmentIds: string[];
};

export function useAskDoubt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: AskDoubtInput) =>
      rpc<string>('ask_doubt', {
        p_course: i.courseId,
        p_assignment: i.assignmentId,
        p_question_ref: i.questionRef?.trim() || null,
        p_title: i.title.trim(),
        p_body: i.body.trim(),
        p_visibility: i.visibility,
        p_anonymous: i.anonymous,
        p_attachment_ids: i.attachmentIds,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: doubtKeys.all });
      void qc.invalidateQueries({ queryKey: keys.myStats });
    },
  });
}

export function useReplyDoubt(doubtId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { body: string; isAnswer: boolean; attachmentIds: string[] }) => rpc<string>('reply_doubt', { p_doubt: doubtId, p_body: i.body.trim(), p_is_answer: i.isAnswer, p_attachment_ids: i.attachmentIds }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: doubtKeys.all }),
  });
}

export function useSetDoubtStatus(doubtId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (status: DoubtStatus) => rpc<void>('set_doubt_status', { p_doubt: doubtId, p_status: status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: doubtKeys.all });
      void qc.invalidateQueries({ queryKey: keys.myStats });
    },
  });
}

/** Professor/TA: mark or unmark an existing reply as the answer (`mark_answer`). */
export function useMarkAnswer(doubtId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { replyId: string; on: boolean }) => rpc<void>('mark_answer', { p_reply: v.replyId, p_on: v.on }),
    onSettled: () => void qc.invalidateQueries({ queryKey: doubtKeys.all }),
  });
}

/** Toggle "helpful" on a reply, optimistically. */
export function useMarkHelpful(doubtId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { replyId: string; on: boolean }) => rpc<void>('mark_helpful', { p_reply: v.replyId, p_on: v.on }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: doubtKeys.replies(doubtId) });
      const prev = qc.getQueryData<DoubtReplyRow[]>(doubtKeys.replies(doubtId));
      if (prev) {
        qc.setQueryData<DoubtReplyRow[]>(
          doubtKeys.replies(doubtId),
          prev.map((r) => (r.id === v.replyId ? { ...r, i_marked_helpful: v.on, helpful_count: Math.max(0, r.helpful_count + (v.on ? 1 : -1)) } : r)),
        );
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(doubtKeys.replies(doubtId), ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: doubtKeys.all }),
  });
}
