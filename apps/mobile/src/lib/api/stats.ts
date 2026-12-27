import { useQuery } from '@tanstack/react-query';

import { readRows, view } from '@/lib/api/core';
import { useAllAssignments } from '@/lib/api/assignments';
import { needsGrading } from '@/lib/grading';

export const statsKeys = { prof: ['prof-stats'] as const };

export type RegradeSummary = { id: string; submission_id: string; assignment_title: string; student_name: string | null; reason: string; status: string; window_ends_at: string | null; created_at: string };
export type DoubtSummary = { id: string; course_id: string; title: string; status: string; sla_due_at: string | null; created_at: string };

/** Professor home counters from existing views: open regrades and unanswered doubts. */
export function useProfessorQueues() {
  return useQuery({
    queryKey: statsKeys.prof,
    queryFn: async () => {
      const [regrades, doubts] = await Promise.all([
        readRows<RegradeSummary>(view('v_regrades').eq('status', 'open').order('created_at', { ascending: true })),
        readRows<DoubtSummary>(view('v_doubts').eq('status', 'open').order('created_at', { ascending: true }).limit(100)),
      ]);
      return { regrades, doubts };
    },
  });
}

/** Assignments with ungraded submissions, most waiting first (derived from `v_assignments` counts). */
export function useNeedsReview() {
  const q = useAllAssignments();
  const rows = (q.data ?? [])
    .map((a) => ({ a, waiting: needsGrading(a.submitted_count, a.graded_count) }))
    .filter((x) => x.waiting > 0 && x.a.status !== 'draft')
    .sort((x, y) => y.waiting - x.waiting);
  return { ...q, rows, totalWaiting: rows.reduce((s, x) => s + x.waiting, 0) };
}
