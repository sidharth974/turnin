import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readRows, rpc, view } from '@/lib/api/core';
import { keys } from '@/lib/query';
import { rosterRowsForRpc, type RosterRow } from '@/lib/roster';
import type { RosterRow as RosterEntry } from '@/types/db';

/** Roster of a course (professors of that course only): `v_roster`, newest first. */
export function useRoster(courseId: string | undefined) {
  return useQuery({
    queryKey: keys.roster(courseId ?? 'none'),
    enabled: !!courseId,
    queryFn: () => readRows<RosterEntry>(view('v_roster').eq('course_id', courseId!).order('roll_no', { ascending: true })),
  });
}

export type AddRosterInput = { course_id: string; roll_no?: string | null; full_name: string; email?: string | null; phone?: string | null };

/** `roster_add`: one student. Returns the new roster id. If the student is already registered they join immediately. */
export function useAddRosterStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: AddRosterInput) =>
      rpc<string>('roster_add', {
        p_course: i.course_id,
        p_roll_no: i.roll_no ?? null,
        p_full_name: i.full_name.trim(),
        p_email: i.email ?? null,
        p_phone: i.phone ?? null,
      }),
    onSuccess: (_id, i) => invalidateRoster(qc, i.course_id),
  });
}

export type RosterImportResult = { added: number; updated: number; skipped: number; errors: { row: number; reason: string }[] };

/** `roster_import`: up to 2000 rows (use `parseRosterCsv` from `@/lib/roster` to build them). */
export function useImportRoster() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { course_id: string; rows: (RosterRow & { line?: number })[] }) =>
      rpc<RosterImportResult>('roster_import', { p_course: i.course_id, p_rows: rosterRowsForRpc(i.rows) }),
    onSuccess: (_r, i) => invalidateRoster(qc, i.course_id),
  });
}

/** `roster_update`: patch keys roll_no, full_name, email, phone. */
export function useUpdateRosterEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { course_id: string; roster_id: string; patch: Partial<Pick<RosterRow, 'roll_no' | 'full_name' | 'email' | 'phone'>> }) =>
      rpc('roster_update', { p_roster: i.roster_id, p_patch: i.patch }),
    onSuccess: (_r, i) => invalidateRoster(qc, i.course_id),
  });
}

/** `roster_remove`: also removes the student's membership of the course. */
export function useRemoveRosterStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { course_id: string; roster_id: string }) => rpc('roster_remove', { p_course: i.course_id, p_roster: i.roster_id }),
    onSuccess: (_r, i) => invalidateRoster(qc, i.course_id),
  });
}

function invalidateRoster(qc: ReturnType<typeof useQueryClient>, courseId: string) {
  void qc.invalidateQueries({ queryKey: keys.roster(courseId) });
  void qc.invalidateQueries({ queryKey: keys.courses });
}
