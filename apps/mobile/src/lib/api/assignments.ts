import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AttachmentRef } from '@/lib/api/files';
import { readRows, readOne, rpc, view } from '@/lib/api/core';
import type { AssignmentKind } from '@/lib/composer';
import type { LatePolicy, RubricItem } from '@/lib/grading';
import type { MyStatus } from '@/lib/status';
import type { QuizKeyRow, QuizQuestion } from '@/lib/quiz';
import { keys, useRealtimeInvalidate } from '@/lib/query';

export type AssignmentStatus = 'draft' | 'scheduled' | 'published' | 'closed';

export type AssignmentSettings = {
  allowed_ext?: string[];
  max_files?: number;
  max_mb?: number;
  paste_policy?: string;
  languages?: string[];
  time_limit_ms?: number;
  memory_mb?: number;
  show_hidden_results?: boolean;
  require_text?: boolean;
  hold_quiz_results?: boolean;
};

export type VisibleTest = { id: string; name: string; stdin: string; expected_stdout: string; points: number };

/** `v_assignments` row (students see published/closed only; professors see everything in their courses). */
export type AssignmentRow = {
  id: string;
  course_id: string;
  course_code: string;
  course_title: string;
  kind: AssignmentKind;
  title: string;
  instructions: string | null;
  points: number;
  due_at: string | null;
  publish_at: string | null;
  status: AssignmentStatus;
  late_policy: LatePolicy;
  allow_resubmit: boolean;
  settings: AssignmentSettings | null;
  rubric: RubricItem[] | null;
  starter_files: Record<string, string> | null;
  attachments: AttachmentRef[] | null;
  visible_tests: VisibleTest[] | null;
  hidden_test_count: number;
  created_at: string;
  my_status?: MyStatus | null;
  my_score?: number | null;
  student_count?: number | null;
  submitted_count?: number | null;
  graded_count?: number | null;
};

export type TestCaseRow = { id: string; assignment_id: string; ord: number; name: string; stdin: string; expected_stdout: string; is_hidden: boolean; points: number; compare: 'exact' | 'trim' | 'tokens' };
export type LanguageRow = { id: string; label: string; version: string | null; ext: string; editor_mode: string | null };

export const assignmentKeys = {
  all: ['assignments'] as const,
  list: (courseId: string) => ['assignments', 'course', courseId] as const,
  mine: ['assignments', 'all'] as const,
  one: (id: string) => ['assignments', 'one', id] as const,
  quiz: (id: string) => ['assignments', 'quiz', id] as const,
  quizKeys: (id: string) => ['assignments', 'quiz-keys', id] as const,
  tests: (id: string) => ['assignments', 'tests', id] as const,
};

/** Assignments of one course, soonest deadline first (undated last). */
export function useAssignments(courseId: string | undefined) {
  useRealtimeInvalidate('assignments', [assignmentKeys.list(courseId ?? 'none')], { filter: `course_id=eq.${courseId}`, enabled: !!courseId });
  return useQuery({
    queryKey: assignmentKeys.list(courseId ?? 'none'),
    enabled: !!courseId,
    queryFn: () => readRows<AssignmentRow>(view('v_assignments').eq('course_id', courseId!).order('due_at', { ascending: true, nullsFirst: false })),
  });
}

/** Every assignment visible to me across all courses (home, reviews). */
export function useAllAssignments() {
  useRealtimeInvalidate('assignments', [assignmentKeys.mine]);
  return useQuery({
    queryKey: assignmentKeys.mine,
    queryFn: () => readRows<AssignmentRow>(view('v_assignments').order('due_at', { ascending: true, nullsFirst: false })),
  });
}

export function useAssignment(id: string | undefined) {
  return useQuery({
    queryKey: assignmentKeys.one(id ?? 'none'),
    enabled: !!id && id !== 'new',
    queryFn: () => readOne<AssignmentRow>(view('v_assignments').eq('id', id!).limit(1)),
  });
}

export function useLanguages() {
  return useQuery({ queryKey: keys.languages, staleTime: 600_000, queryFn: () => readRows<LanguageRow>(view('v_languages').order('label', { ascending: true })) });
}

export function useQuizQuestions(assignmentId: string | undefined) {
  return useQuery({
    queryKey: assignmentKeys.quiz(assignmentId ?? 'none'),
    enabled: !!assignmentId,
    queryFn: () => readRows<QuizQuestion>(view('v_quiz_questions').eq('assignment_id', assignmentId!).order('ord', { ascending: true })),
  });
}

/** Answer keys: professors only (the view returns nothing for students). */
export function useQuizKeys(assignmentId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: assignmentKeys.quizKeys(assignmentId ?? 'none'),
    enabled: !!assignmentId && enabled,
    queryFn: async () => {
      const qs = await readRows<{ id: string }>(view('v_quiz_questions').select('id').eq('assignment_id', assignmentId!));
      if (qs.length === 0) return [] as QuizKeyRow[];
      return readRows<QuizKeyRow>(view('v_quiz_keys').in('question_id', qs.map((q) => q.id)));
    },
  });
}

export function useTestCases(assignmentId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: assignmentKeys.tests(assignmentId ?? 'none'),
    enabled: !!assignmentId && enabled,
    queryFn: () => readRows<TestCaseRow>(view('v_test_cases_prof').eq('assignment_id', assignmentId!).order('ord', { ascending: true })),
  });
}

function useInvalidateAssignments() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: assignmentKeys.all });
    void qc.invalidateQueries({ queryKey: keys.agenda });
    void qc.invalidateQueries({ queryKey: keys.courses });
  };
}

export type SaveAssignmentInput = {
  /** undefined = create. */
  id?: string;
  course_id: string;
  payload: Record<string, unknown>;
  questions?: unknown[] | null;
  tests?: unknown[] | null;
  /** After saving, also call publish_assignment (draft -> published now). */
  publishNow?: boolean;
};

/** Create or update an assignment, replace its questions/tests, optionally publish. Returns the id. */
export function useSaveAssignment() {
  const inv = useInvalidateAssignments();
  return useMutation({
    mutationFn: async (i: SaveAssignmentInput): Promise<string> => {
      let id = i.id;
      if (id) await rpc('update_assignment', { p_id: id, p_patch: i.payload });
      else id = await rpc<string>('create_assignment', { p_course: i.course_id, p_payload: i.payload });
      if (i.questions) await rpc('set_quiz_questions', { p_assignment: id, p_questions: i.questions });
      if (i.tests) await rpc('set_test_cases', { p_assignment: id, p_tests: i.tests });
      if (i.publishNow) await rpc('publish_assignment', { p_id: id });
      return id;
    },
    onSuccess: inv,
  });
}

export function usePublishAssignment() {
  const inv = useInvalidateAssignments();
  return useMutation({ mutationFn: (id: string) => rpc('publish_assignment', { p_id: id }), onSuccess: inv });
}
export function useCloseAssignment() {
  const inv = useInvalidateAssignments();
  return useMutation({ mutationFn: (id: string) => rpc('close_assignment', { p_id: id }), onSuccess: inv });
}
export function useDeleteAssignment() {
  const inv = useInvalidateAssignments();
  return useMutation({ mutationFn: (id: string) => rpc('delete_assignment', { p_id: id }), onSuccess: inv });
}

/** Copy an assignment (with its quiz / tests) into a new draft with " (copy)" and no dates. */
export function useDuplicateAssignment() {
  const inv = useInvalidateAssignments();
  return useMutation({
    mutationFn: async (a: AssignmentRow): Promise<string> => {
      const id = await rpc<string>('create_assignment', {
        p_course: a.course_id,
        p_payload: {
          kind: a.kind,
          title: `${a.title} (copy)`,
          instructions: a.instructions ?? '',
          points: a.points,
          late_policy: a.late_policy,
          allow_resubmit: a.allow_resubmit,
          settings: a.settings ?? {},
          rubric: a.rubric ?? [],
          starter_files: a.starter_files ?? {},
          status: 'draft',
        },
      });
      if (a.kind === 'quiz') {
        const qs = await readRows<QuizQuestion>(view('v_quiz_questions').eq('assignment_id', a.id).order('ord', { ascending: true }));
        const ks = qs.length ? await readRows<QuizKeyRow>(view('v_quiz_keys').in('question_id', qs.map((q) => q.id))) : [];
        const byId = new Map(ks.map((k) => [k.question_id, k]));
        if (qs.length) await rpc('set_quiz_questions', { p_assignment: id, p_questions: qs.map((q) => ({ kind: q.kind, prompt: q.prompt, options: q.options, points: q.points, answer: byId.get(q.id)?.answer ?? (q.kind === 'multi' ? [0] : q.kind === 'mcq' ? 0 : ''), explanation: byId.get(q.id)?.explanation ?? '' })) });
      }
      if (a.kind === 'code') {
        const ts = await readRows<TestCaseRow>(view('v_test_cases_prof').eq('assignment_id', a.id).order('ord', { ascending: true }));
        if (ts.length) await rpc('set_test_cases', { p_assignment: id, p_tests: ts.map((t) => ({ name: t.name, stdin: t.stdin, expected_stdout: t.expected_stdout, is_hidden: t.is_hidden, points: t.points, compare: t.compare })) });
      }
      return id;
    },
    onSuccess: inv,
  });
}
