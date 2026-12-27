/** Integrity API: summaries, revisions, similarity matches, cases. Row types come from `@/types/db`. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { invokeFn, readOne, readRows, rpc, view } from '@/lib/api/core';
import { supabase } from '@/lib/supabase';
import type { CaseOutcome, CaseStatus, CodePayload, IntegritySummaryRow, MatchStatus, MyCasesRow, RevisionsRow, SimilarityMatchesRow, SubmissionFlags } from '@/types/db';

export type { IntegritySummaryRow, MyCasesRow, RevisionsRow, SimilarityMatchesRow };

/**
 * Professor view of an integrity case. NOT in the original contract: expected view `turnin.v_cases`
 * (see the report). Students use `v_my_cases` and never see the other party.
 */
export type CaseRow = {
  id: string;
  assignment_id: string;
  assignment_title: string;
  submission_id: string;
  student_id: string;
  student_name: string;
  match_id: string | null;
  status: CaseStatus;
  professor_note: string | null;
  student_response: string | null;
  outcome: CaseOutcome | null;
  resolution_note: string | null;
  created_at: string;
  responded_at: string | null;
  resolved_at: string | null;
};

export type MatchedSubmission = { id: string; student_name: string; answer_text: string; code: CodePayload | null; assignment_id: string };

export const integrityKeys = {
  summary: (sid: string) => ['integrity', 'summary', sid] as const,
  revisions: (sid: string) => ['integrity', 'revisions', sid] as const,
  subMatches: (sid: string) => ['integrity', 'sub-matches', sid] as const,
  matches: (aid: string) => ['integrity', 'matches', aid] as const,
  matchSubs: (a: string, b: string) => ['integrity', 'match-subs', a, b] as const,
  flags: (sid: string) => ['integrity', 'flags', sid] as const,
  myCase: (id: string) => ['integrity', 'my-case', id] as const,
  profCase: (id: string) => ['integrity', 'case', id] as const,
  caseForSub: (sid: string) => ['integrity', 'case-for-sub', sid] as const,
  all: ['integrity'] as const,
};

export function useIntegritySummary(submissionId: string | undefined) {
  return useQuery({
    queryKey: integrityKeys.summary(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: () => readOne<IntegritySummaryRow>(view('v_integrity_summary').eq('submission_id', submissionId!).limit(1)),
  });
}

export function useRevisions(submissionId: string | undefined) {
  return useQuery({
    queryKey: integrityKeys.revisions(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: () => readRows<RevisionsRow>(view('v_revisions').eq('submission_id', submissionId!).order('seq', { ascending: true }).limit(3000)),
  });
}

export function useSubmissionMatches(submissionId: string | undefined) {
  return useQuery({
    queryKey: integrityKeys.subMatches(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: () =>
      readRows<SimilarityMatchesRow>(view('v_similarity_matches').or(`submission_a.eq.${submissionId},submission_b.eq.${submissionId}`).order('score', { ascending: false }).limit(50)),
  });
}

export function useMatches(assignmentId: string | undefined) {
  return useQuery({
    queryKey: integrityKeys.matches(assignmentId ?? 'none'),
    enabled: !!assignmentId,
    queryFn: () => readRows<SimilarityMatchesRow>(view('v_similarity_matches').eq('assignment_id', assignmentId!).order('score', { ascending: false }).limit(1000)),
  });
}

/** Both submissions of a match (professor view): names, files and answer text for the side-by-side. */
export function useMatchSubmissions(a: string | undefined, b: string | undefined) {
  return useQuery({
    queryKey: integrityKeys.matchSubs(a ?? 'none', b ?? 'none'),
    enabled: !!a && !!b,
    queryFn: async () => {
      const { data, error } = await supabase.from('v_submissions').select('id, assignment_id, student_name, answer_text, code').in('id', [a!, b!]);
      if (error) throw error;
      const rows = (data ?? []) as MatchedSubmission[];
      return { a: rows.find((r) => r.id === a) ?? null, b: rows.find((r) => r.id === b) ?? null };
    },
  });
}

export function useSubmissionFlags(submissionId: string | undefined) {
  return useQuery({
    queryKey: integrityKeys.flags(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: async () => {
      const { data, error } = await supabase.from('v_submissions').select('id, assignment_id, flags').eq('id', submissionId!).limit(1);
      if (error) throw error;
      return ((data ?? [])[0] ?? null) as { id: string; assignment_id: string; flags: SubmissionFlags } | null;
    },
  });
}

/** The unresolved case for a submission, or null (also null when `v_cases` is not deployed). */
export function useCaseForSubmission(submissionId: string | undefined) {
  return useQuery({
    queryKey: integrityKeys.caseForSub(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: async () => {
      const { data, error } = await supabase.from('v_cases').select('*').eq('submission_id', submissionId!).neq('status', 'resolved').limit(1);
      if (error) return null;
      return ((data ?? [])[0] ?? null) as CaseRow | null;
    },
  });
}

export function useMyCase(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: integrityKeys.myCase(id ?? 'none'),
    enabled: !!id && enabled,
    queryFn: () => readOne<MyCasesRow>(view('v_my_cases').eq('id', id!).limit(1)),
  });
}

export function useProfCase(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: integrityKeys.profCase(id ?? 'none'),
    enabled: !!id && enabled,
    queryFn: () => readOne<CaseRow>(view('v_cases').eq('id', id!).limit(1)),
  });
}

function useInvalidateIntegrity() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: integrityKeys.all });
}

export type SimilarityRunResult = { submissions: number; matches: number; stored: number };

export function useRunSimilarity() {
  const done = useInvalidateIntegrity();
  return useMutation({
    mutationFn: (assignmentId: string) => invokeFn<SimilarityRunResult>('turnin-similarity', { assignment_id: assignmentId }),
    onSuccess: done,
  });
}

export function useDecideMatch() {
  const done = useInvalidateIntegrity();
  return useMutation({
    mutationFn: (v: { match: string; status: MatchStatus; note?: string | null }) => rpc<null>('decide_match', { p_match: v.match, p_status: v.status, p_note: v.note ?? null }),
    onSuccess: done,
  });
}

export function useOpenCase() {
  const done = useInvalidateIntegrity();
  return useMutation({
    mutationFn: (v: { match: string | null; submission: string; note?: string | null }) => rpc<string>('open_case', { p_match: v.match, p_submission: v.submission, p_note: v.note ?? null }),
    onSuccess: done,
  });
}

export function useRespondToCase() {
  const done = useInvalidateIntegrity();
  return useMutation({ mutationFn: (v: { id: string; text: string }) => rpc<null>('respond_to_case', { p_case: v.id, p_text: v.text }), onSuccess: done });
}

export function useResolveCase() {
  const done = useInvalidateIntegrity();
  return useMutation({
    mutationFn: (v: { id: string; outcome: CaseOutcome; note?: string | null }) => rpc<null>('resolve_case', { p_case: v.id, p_outcome: v.outcome, p_note: v.note ?? null }),
    onSuccess: done,
  });
}

export type AssignmentLite = { id: string; title: string; kind: string; course_id: string; course_code: string; submitted_count: number | null };

/** Minimal assignment info for the integrity screens (professor view of `v_assignments`). */
export function useAssignmentLite(assignmentId: string | undefined) {
  return useQuery({
    queryKey: ['integrity', 'assignment', assignmentId ?? 'none'],
    enabled: !!assignmentId,
    queryFn: async () => {
      const { data, error } = await supabase.from('v_assignments').select('id, title, kind, course_id, course_code, submitted_count').eq('id', assignmentId!).limit(1);
      if (error) throw error;
      return ((data ?? [])[0] ?? null) as AssignmentLite | null;
    },
  });
}
