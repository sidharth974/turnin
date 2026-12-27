import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readOne, readRows, rpc, view } from '@/lib/api/core';

export type PendingFaculty = { user_id: string; email: string | null; full_name: string; institution_name: string | null; created_at: string };
export type AdminOverview = { users: number; students: number; professors: number; courses: number; submissions: number; open_reports: number };
export type InstitutionRow = { id: string; name: string; domains: string[]; auto_approve_faculty: boolean };
export type ConfigRow = { key: string; value: unknown; updated_at?: string };

export const adminKeys = { pending: ['admin', 'pending'] as const, overview: ['admin', 'overview'] as const, institutions: ['admin', 'institutions'] as const, config: ['admin', 'config'] as const };

/** Config keys the console may edit (the server also refuses secret*). Other keys are listed read-only. */
export const SAFE_CONFIG_KEYS = ['regrade_window_days', 'return_window_days', 'doubt_sla_hours', 'default_phone_cc', 'max_text_chars', 'max_attachments_per_submission', 'max_upload_mb', 'max_material_mb', 'similarity_min_score', 'similarity_auto_run'] as const;

export function usePendingFaculty() {
  return useQuery({ queryKey: adminKeys.pending, queryFn: () => readRows<PendingFaculty>(view('v_admin_pending_faculty').order('created_at', { ascending: true })) });
}
export function useAdminOverview() {
  return useQuery({ queryKey: adminKeys.overview, queryFn: () => readOne<AdminOverview>(view('v_admin_overview').limit(1)) });
}
/** Needs the `v_admin_institutions` view (see report): id, name, domains, auto_approve_faculty. */
export function useInstitutions() {
  return useQuery({ queryKey: adminKeys.institutions, queryFn: () => readRows<InstitutionRow>(view('v_admin_institutions').order('name', { ascending: true })) });
}
/** Needs the `v_admin_config` view (see report): key, value, updated_at. */
export function useAppConfig() {
  return useQuery({ queryKey: adminKeys.config, queryFn: () => readRows<ConfigRow>(view('v_admin_config').order('key', { ascending: true })) });
}

export function useDecideFaculty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { user_id: string; approve: boolean }) => rpc('admin_decide_faculty', { p_user: i.user_id, p_approve: i.approve }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.pending });
      void qc.invalidateQueries({ queryKey: adminKeys.overview });
    },
  });
}

export function useUpsertInstitution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { id: string | null; name: string; domains: string[]; auto_approve: boolean }) => rpc<string>('admin_upsert_institution', { p_id: i.id, p_name: i.name, p_domains: i.domains, p_auto_approve: i.auto_approve }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminKeys.institutions }),
  });
}

export function useAddFacultyEmail() {
  return useMutation({ mutationFn: (i: { institution_id: string; email: string }) => rpc('admin_add_faculty_email', { p_institution: i.institution_id, p_email: i.email }) });
}

export function useSetConfig() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: { key: string; value: unknown }) => rpc('admin_set_config', { p_key: i.key, p_value: i.value }), onSuccess: () => void qc.invalidateQueries({ queryKey: adminKeys.config }) });
}

export { configToText, parseConfigInput } from '@/lib/api/admin-pure';
