import { HttpError } from './errors.ts';

export type RunStatus = 'ok' | 'compile_error' | 'runtime_error' | 'timeout' | 'memory';

export interface RunnerRequest {
  language: string;
  files: Record<string, string>;
  stdin?: string;
  time_limit_ms?: number;
  memory_mb?: number;
}

export interface RunnerResult {
  status: RunStatus;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  time_ms: number;
  memory_kb: number | null;
  compile_output: string;
  truncated: boolean;
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

/** HMAC-SHA256(secret, timestamp + body) as lowercase hex: identical to services/runner/src/hmac.ts. */
export async function signRunnerRequest(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(timestamp + body)));
}

export interface RunnerClientOptions {
  url: string;
  secret: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** extra wall-clock slack on top of the program time limit (compile + container start) */
  slackMs?: number;
}

/** Calls the runner. Retries once when the runner reports it is busy. Never throws raw network errors. */
export async function callRunner(opts: RunnerClientOptions, req: RunnerRequest): Promise<RunnerResult> {
  const doFetch = opts.fetchImpl ?? fetch;
  const now = opts.now ?? Date.now;
  const body = JSON.stringify(req);
  const timeout = (req.time_limit_ms ?? 5000) + (opts.slackMs ?? 120_000);
  for (let attempt = 0; attempt < 3; attempt++) {
    const ts = String(Math.floor(now() / 1000));
    const sig = await signRunnerRequest(opts.secret, ts, body);
    let res: Response;
    try {
      res = await doFetch(opts.url.replace(/\/+$/, '') + '/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-turnin-ts': ts, 'x-turnin-sig': sig },
        body,
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new HttpError(503, 'runner_unavailable');
    }
    if (res.status === 503 && attempt < 2) {
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    if (res.status === 400) {
      const j = await res.json().catch(() => ({}));
      throw new HttpError(400, typeof j.error === 'string' ? j.error : 'invalid_input');
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new HttpError(res.status === 503 ? 503 : 502, res.status === 503 ? 'runner_busy' : 'runner_error');
    }
    const j = (await res.json()) as RunnerResult;
    if (!j || typeof j.status !== 'string') throw new HttpError(502, 'runner_error');
    return j;
  }
  throw new HttpError(503, 'runner_busy');
}
