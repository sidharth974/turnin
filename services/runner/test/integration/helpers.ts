import { execFileSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../../src/config.ts';
import { sign } from '../../src/hmac.ts';
import { loadLanguages } from '../../src/languages.ts';
import { setSilent } from '../../src/logger.ts';
import { createServer } from '../../src/server.ts';
import type { RunResult } from '../../src/types.ts';

export const SECRET = 'integration-secret-'.padEnd(40, 'x');

export function hasImage(image: string): boolean {
  try {
    execFileSync('docker', ['image', 'inspect', image], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export async function startRunner(over: Record<string, string> = {}) {
  setSilent(true);
  const cfg = loadConfig({
    RUNNER_SECRET: SECRET,
    RUNNER_CONCURRENCY: '4',
    RUNNER_WORK_DIR: path.join(os.tmpdir(), 'turnin-runner-test'),
    ...over,
  });
  const { server, queue } = createServer(cfg, loadLanguages());
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = async (payload: unknown, opts: { secret?: string; ts?: string; raw?: string } = {}) => {
    const body = opts.raw ?? JSON.stringify(payload);
    const ts = opts.ts ?? String(Math.floor(Date.now() / 1000));
    const res = await fetch(`${base}/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-turnin-ts': ts, 'x-turnin-sig': sign(opts.secret ?? SECRET, ts, body) },
      body,
    });
    return { status: res.status, json: (await res.json()) as RunResult & { error?: string } };
  };
  const run = async (language: string, files: Record<string, string>, extra: Record<string, unknown> = {}) => {
    const r = await post({ language, files, ...extra });
    if (r.status !== 200) throw new Error(`runner ${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  };
  return { base, post, run, queue, close: () => new Promise<void>((r) => server.close(() => r())) };
}
