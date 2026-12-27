import os from 'node:os';
import path from 'node:path';

export interface Config {
  secret: string;
  port: number;
  host: string;
  concurrency: number;
  maxQueue: number;
  maxTimeMs: number;
  maxMemoryMb: number;
  maxBodyBytes: number;
  pidsLimit: number;
  workDir: string;
  dockerBin: string;
  dockerRuntime: string;
  languagesFile: string;
  replayWindowSec: number;
}

const int = (v: string | undefined, d: number, min: number, max: number): number => {
  if (v === undefined || v === '') return d;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`invalid integer env value: ${v}`);
  return n;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const secret = env.RUNNER_SECRET ?? '';
  if (secret.length < 32) throw new Error('RUNNER_SECRET must be set and at least 32 characters');
  return {
    secret,
    port: int(env.PORT, 8080, 1, 65535),
    host: env.HOST || '0.0.0.0',
    concurrency: int(env.RUNNER_CONCURRENCY, 4, 1, 64),
    maxQueue: int(env.RUNNER_MAX_QUEUE, 64, 0, 10_000),
    maxTimeMs: int(env.RUNNER_MAX_TIME_MS, 10_000, 100, 120_000),
    maxMemoryMb: int(env.RUNNER_MAX_MEMORY_MB, 1024, 16, 8192),
    maxBodyBytes: int(env.RUNNER_MAX_BODY_BYTES, 1_048_576, 1024, 16_777_216),
    pidsLimit: int(env.RUNNER_PIDS_LIMIT, 128, 8, 4096),
    workDir: env.RUNNER_WORK_DIR || path.join(os.tmpdir(), 'turnin-runner'),
    dockerBin: env.RUNNER_DOCKER_BIN || 'docker',
    dockerRuntime: env.RUNNER_DOCKER_RUNTIME || '',
    languagesFile: env.RUNNER_LANGUAGES_FILE || '',
    replayWindowSec: 60,
  };
}

/** Hard output limits. */
export const OUTPUT_CAP_BYTES = 64 * 1024;
export const COMPILE_OUTPUT_CAP_BYTES = 32 * 1024;
export const MAX_STDIN_BYTES = 256 * 1024;
