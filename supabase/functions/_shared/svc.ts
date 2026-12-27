import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { fromRpcError } from './errors.ts';

/**
 * Service-role-only helpers. The contract (docs/ARCHITECTURE.md section 3, "Private") defines them in schema
 * `turnin_private`; the edge functions call the `turnin.svc_*` wrappers (EXECUTE for service_role only) through PostgREST
 * with the service-role key, so `turnin_private` itself is never exposed. All such calls live here so a rename
 * (e.g. to `turnin.svc_*` wrappers) is a one-file change.
 */
export const PRIVATE_SCHEMA = 'turnin';

export async function svcRpc<T = unknown>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.schema(PRIVATE_SCHEMA).rpc(fn, args);
  if (error) throw fromRpcError(error);
  return data as T;
}

export const recordCodeRun = (
  db: SupabaseClient,
  a: { student: string; assignment: string; kind: 'run' | 'test' | 'grade'; code: { language: string; files: Record<string, string> }; status: string; passed: number; total: number; score: number; results: unknown },
) =>
  svcRpc<string>(db, 'svc_record_code_run', {
    p_student: a.student,
    p_assignment: a.assignment,
    p_kind: a.kind,
    p_code: a.code,
    p_status: a.status,
    p_passed: a.passed,
    p_total: a.total,
    p_score: a.score,
    p_results: a.results,
  });

export const finalizeAttachment = (db: SupabaseClient, a: { id: string; ok: boolean; reason?: string | null; size?: number; sha256?: string }) =>
  svcRpc<void>(db, 'svc_finalize_attachment', { p_attachment: a.id, p_ok: a.ok, p_reason: a.reason ?? null, p_size: a.size ?? null, p_sha256: a.sha256 ?? null });

export const storeSimilarity = (db: SupabaseClient, assignment: string, matches: unknown[]) =>
  svcRpc<number>(db, 'svc_store_similarity', { p_assignment: assignment, p_matches: matches });

export const effectiveCutoff = (db: SupabaseClient, assignment: string, student: string) =>
  svcRpc<string | null>(db, 'svc_effective_cutoff', { p_assignment: assignment, p_student: student });

/** app_config value (jsonb) or the default. */
export async function configValue<T>(db: SupabaseClient, key: string, fallback: T): Promise<T> {
  const { data } = await db.from('app_config').select('value').eq('key', key).maybeSingle();
  return (data?.value ?? fallback) as T;
}
