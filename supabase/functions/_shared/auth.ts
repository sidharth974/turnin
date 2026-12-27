import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';
import { forbidden, unauthorized } from './errors.ts';

type EnvHost = { Deno?: { env: { get(k: string): string | undefined } }; process?: { env: Record<string, string | undefined> } };
export const env = (name: string): string => {
  const g = globalThis as unknown as EnvHost;
  return (g.Deno ? g.Deno.env.get(name) : g.process?.env[name]) ?? '';
};
export const requireEnv = (name: string): string => {
  const v = env(name);
  if (!v) throw new Error(`missing env ${name}`);
  return v;
};

const opts = { auth: { persistSession: false, autoRefreshToken: false }, db: { schema: 'turnin' } } as const;

/** Service-role client on schema `turnin`. Bypasses RLS: use only after authenticating/authorising the caller. */
export const serviceClient = (): SupabaseClient =>
  createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), opts) as unknown as SupabaseClient;

/** Client that acts as the user (RLS + RPC auth.uid() apply). */
export const userClient = (jwt: string): SupabaseClient =>
  createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
    ...opts,
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  }) as unknown as SupabaseClient;

export interface AuthedUser {
  user: User;
  jwt: string;
  db: SupabaseClient; // as the user
}

export const bearer = (req: Request): string | null => {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get('Authorization') ?? '');
  return m ? m[1]!.trim() : null;
};

/** Verifies the JWT against Supabase Auth. Throws 401 when invalid. */
export async function authenticate(req: Request): Promise<AuthedUser> {
  const jwt = bearer(req);
  if (!jwt) throw unauthorized();
  const db = userClient(jwt);
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw unauthorized();
  return { user: data.user, jwt, db };
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** pg_cron/pg_net callers: header `x-cron-secret` must equal TURNIN_CRON_SECRET. */
export const isCron = (req: Request): boolean => safeEqual(req.headers.get('x-cron-secret') ?? '', env('TURNIN_CRON_SECRET'));

/** Bearer token equals the service-role key (internal server-to-server calls). */
export const isServiceRole = (req: Request): boolean => safeEqual(bearer(req) ?? '', env('SUPABASE_SERVICE_ROLE_KEY'));

export function requireCronOrService(req: Request): void {
  if (!isCron(req) && !isServiceRole(req)) throw forbidden();
}
