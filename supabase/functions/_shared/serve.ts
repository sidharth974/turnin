import { corsHeaders, json, preflight } from './cors.ts';
import { HttpError, toHttpError } from './errors.ts';

/** Wraps a handler with CORS, method check and uniform error JSON ({error: code}). Internals never leak. */
export function handler(name: string, fn: (req: Request) => Promise<Response>): (req: Request) => Promise<Response> {
  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      return await fn(req);
    } catch (e) {
      const err = toHttpError(e);
      if (err.status >= 500 && !(e instanceof HttpError)) {
        console.error(JSON.stringify({ fn: name, level: 'error', msg: String((e as Error)?.message ?? e).slice(0, 300) }));
      }
      const headers: Record<string, string> = { ...corsHeaders };
      if (err.status === 429 && typeof err.extra?.retry_after === 'number') headers['Retry-After'] = String(err.extra.retry_after);
      return json({ error: err.code, ...(err.extra ?? {}) }, err.status, headers);
    }
  };
}

export const isUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
