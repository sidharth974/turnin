/** Errors carrying an HTTP status and a stable machine code (the DB raises the same codes as RPC error messages). */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public extra?: Record<string, unknown>,
  ) {
    super(code);
  }
}

export const badRequest = (code = 'invalid_input', extra?: Record<string, unknown>) => new HttpError(400, code, extra);
export const unauthorized = (code = 'unauthorized') => new HttpError(401, code);
export const forbidden = (code = 'forbidden') => new HttpError(403, code);
export const notFound = (code = 'not_found') => new HttpError(404, code);
export const conflict = (code: string) => new HttpError(409, code);
export const tooMany = (retryAfterSec: number) => new HttpError(429, 'rate_limited', { retry_after: retryAfterSec });

const RPC_STATUS: Record<string, number> = {
  invalid_input: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_member: 403,
  not_owner: 403,
  not_found: 404,
  deadline_passed: 409,
  already_submitted: 409,
  grade_run_required: 409,
  not_published: 409,
  conflict: 409,
  rate_limited: 429,
};

/** Maps a PostgREST/RPC error (`message` is a stable code per the contract) to an HttpError. */
export function fromRpcError(err: { message?: string; code?: string } | null | undefined): HttpError {
  const raw = (err?.message ?? '').trim();
  const code = /^[a-z][a-z0-9_]{2,60}$/.test(raw) ? raw : 'internal';
  if (code === 'internal') return new HttpError(500, 'internal');
  return new HttpError(RPC_STATUS[code] ?? 400, code);
}

/** Never leak internals: unknown errors become `internal`. */
export function toHttpError(e: unknown): HttpError {
  return e instanceof HttpError ? e : new HttpError(500, 'internal');
}
