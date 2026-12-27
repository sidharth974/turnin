import { chmod, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Config } from './config.ts';
import { COMPILE_OUTPUT_CAP_BYTES, MAX_STDIN_BYTES, OUTPUT_CAP_BYTES } from './config.ts';
import { dockerExec } from './docker.ts';
import { log } from './logger.ts';
import { expandCommand, resolveEntry, sanitizeFiles } from './sanitize.ts';
import { mapCompileStatus, mapRunStatus, parseCgroupStats, STATS_PROBE } from './status.ts';
import { HttpError, type LanguageSpec, type RunRequest, type RunResult } from './types.ts';
import type { LanguageMap } from './languages.ts';

const clamp = (v: unknown, def: number, min: number, max: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : def;
  return Math.min(max, Math.max(min, n));
};

export interface ValidatedRun {
  lang: LanguageSpec;
  languageId: string;
  files: { name: string; content: string }[];
  entry: string;
  stdin: string;
  timeLimitMs: number;
  memoryMb: number;
}

export function validateRequest(body: unknown, cfg: Config, languages: LanguageMap): ValidatedRun {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'invalid_body');
  const r = body as Partial<RunRequest>;
  if (typeof r.language !== 'string' || !Object.hasOwn(languages, r.language)) throw new HttpError(400, 'unknown_language');
  const lang = languages[r.language]!;
  const sf = sanitizeFiles(r.files);
  if (!sf.ok) throw new HttpError(400, sf.error);
  const stdin = r.stdin === undefined ? '' : r.stdin;
  if (typeof stdin !== 'string') throw new HttpError(400, 'stdin_invalid');
  if (Buffer.byteLength(stdin, 'utf8') > MAX_STDIN_BYTES) throw new HttpError(400, 'stdin_too_large');
  const names = sf.files.map((f) => f.name);
  const entry = resolveEntry(lang, names);
  if (!entry) throw new HttpError(400, 'no_source_file');
  const memoryMb = Math.max(
    clamp(r.memory_mb, 256, 16, cfg.maxMemoryMb),
    Math.min(lang.min_memory_mb ?? 0, cfg.maxMemoryMb),
  );
  return {
    lang,
    languageId: r.language,
    files: sf.files,
    entry,
    stdin,
    timeLimitMs: clamp(r.time_limit_ms, 5000, 100, cfg.maxTimeMs),
    memoryMb,
  };
}

const LABEL = 'turnin-runner=1';

export function buildRunArgs(cfg: Config, v: ValidatedRun, name: string, srcDir: string): string[] {
  const args = [
    'run', '-d', '--init',
    '--name', name,
    '--label', LABEL,
    '--network', 'none',
    '--read-only',
    '--tmpfs', '/work:rw,exec,nosuid,nodev,size=64m,uid=65534,gid=65534,mode=0755',
    '--tmpfs', '/tmp:rw,exec,nosuid,nodev,size=32m,mode=1777',
    '-v', `${srcDir}:/src:ro`,
    '--memory', `${v.memoryMb}m`,
    '--memory-swap', `${v.memoryMb}m`,
    '--cpus', '1',
    '--pids-limit', String(cfg.pidsLimit),
    '--ulimit', 'nofile=512:512',
    '--ulimit', 'core=0',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--user', '65534:65534',
    '-w', '/work',
    '-e', 'HOME=/work',
    '-e', 'TMPDIR=/tmp',
    '-e', 'LANG=C.UTF-8',
  ];
  for (const [k, val] of Object.entries(v.lang.env ?? {})) args.push('-e', `${k}=${val}`);
  if (cfg.dockerRuntime) args.push('--runtime', cfg.dockerRuntime);
  args.push('--entrypoint', 'sleep', v.lang.image, '3600');
  return args;
}

const shExec = (name: string, script: string, interactive: boolean) => [
  'exec', ...(interactive ? ['-i'] : []), '-w', '/work', name, 'sh', '-c', script,
];

export async function execute(cfg: Config, languages: LanguageMap, body: unknown): Promise<RunResult> {
  const v = validateRequest(body, cfg, languages);
  const id = randomBytes(8).toString('hex');
  const name = `turnin-run-${id}`;
  await mkdir(cfg.workDir, { recursive: true, mode: 0o711 });
  const base = await realpath(cfg.workDir);
  const dir = await mkdtemp(path.join(base, 'r-'));
  const src = path.join(dir, 'src');
  const empty: RunResult = { status: 'ok', stdout: '', stderr: '', exit_code: null, time_ms: 0, memory_kb: null, compile_output: '', truncated: false };
  const t0 = Date.now();
  let created = false;
  const rm_ = () => dockerExec(cfg.dockerBin, ['rm', '-f', name], { timeoutMs: 15_000, maxBytes: 4096 });

  try {
    await chmod(dir, 0o711);
    await mkdir(src, { mode: 0o755 });
    await chmod(src, 0o755);
    for (const f of v.files) {
      const full = path.join(src, f.name);
      await mkdir(path.dirname(full), { recursive: true, mode: 0o755 });
      await writeFile(full, f.content, { mode: 0o644 });
    }
    // chmod every directory we created (mkdir mode is masked by umask).
    for (const f of v.files) {
      let p = path.dirname(path.join(src, f.name));
      while (p.length >= src.length) {
        await chmod(p, 0o755);
        p = path.dirname(p);
      }
    }

    const started = await dockerExec(cfg.dockerBin, buildRunArgs(cfg, v, name, src), { timeoutMs: 60_000, maxBytes: 8192 });
    created = true;
    if (started.code !== 0) {
      const msg = started.stderr;
      log('error', 'container_start_failed', { run: id, language: v.languageId, detail: msg.slice(0, 300) });
      if (/Unable to find image|No such image|pull access denied/i.test(msg)) throw new HttpError(503, 'image_unavailable');
      throw new HttpError(503, 'runner_unavailable');
    }

    const names = v.files.map((f) => f.name);
    const compileCmd = v.lang.compile ? expandCommand(v.lang.compile, v.lang, v.entry, names) : null;
    const runCmd = expandCommand(v.lang.run, v.lang, v.entry, names);

    // Prepare (+ compile): copy the read-only sources into the exec-enabled tmpfs.
    const prep = compileCmd ? `cp -R /src/. /work/ && ( ${compileCmd} ) 2>&1` : 'cp -R /src/. /work/ 2>&1';
    const compileTimeout = v.lang.compile_timeout_ms ?? 30_000;
    const c = await dockerExec(cfg.dockerBin, shExec(name, prep, false), {
      timeoutMs: compileCmd ? compileTimeout : 10_000,
      maxBytes: COMPILE_OUTPUT_CAP_BYTES,
      onKill: () => void rm_(),
    });
    const compileOutput = c.stdout + c.stderr;
    if (!compileCmd) {
      if (c.code !== 0) throw new HttpError(500, 'prepare_failed');
    } else {
      const stats = await readStats(cfg, name);
      const cs = mapCompileStatus({ exitCode: c.code, timedOut: c.timedOut || c.exceeded, oomKills: stats.oomKills });
      if (cs) {
        return {
          ...empty,
          status: cs,
          exit_code: c.code,
          time_ms: Date.now() - t0,
          memory_kb: stats.peakBytes === null ? null : Math.round(stats.peakBytes / 1024),
          compile_output: c.timedOut ? `${compileOutput}\nCompilation timed out after ${compileTimeout} ms` : compileOutput,
          truncated: c.exceeded,
        };
      }
    }

    // Run with its own wall-clock limit.
    const r = await dockerExec(cfg.dockerBin, shExec(name, runCmd, true), {
      input: v.stdin,
      timeoutMs: v.timeLimitMs,
      maxBytes: OUTPUT_CAP_BYTES,
      onKill: () => void rm_(),
    });
    const stats = r.timedOut ? { peakBytes: null, oomKills: 0 } : await readStats(cfg, name);
    const status = mapRunStatus({
      exitCode: r.code,
      timedOut: r.timedOut,
      oomKills: stats.oomKills,
      outputExceeded: r.exceeded,
      stderr: r.stderr,
    });
    return {
      status,
      stdout: r.stdout,
      stderr: r.stderr,
      exit_code: r.timedOut ? null : r.code,
      time_ms: r.ms,
      memory_kb: stats.peakBytes === null ? null : Math.round(stats.peakBytes / 1024),
      compile_output: compileCmd ? compileOutput : '',
      truncated: r.exceeded,
    };
  } finally {
    if (created) await rm_().catch(() => undefined);
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function readStats(cfg: Config, name: string) {
  const s = await dockerExec(cfg.dockerBin, shExec(name, STATS_PROBE, false), { timeoutMs: 5000, maxBytes: 4096 });
  if (s.code !== 0) return { peakBytes: null as number | null, oomKills: 0 };
  return parseCgroupStats(s.stdout);
}

/** Removes containers left behind by a previous crash. Only touches containers carrying our label. */
export async function reapStale(cfg: Config): Promise<number> {
  const ls = await dockerExec(cfg.dockerBin, ['ps', '-aq', '--filter', `label=${LABEL}`], { timeoutMs: 15_000, maxBytes: 65_536 });
  if (ls.code !== 0) return 0;
  const ids = ls.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  if (ids.length) await dockerExec(cfg.dockerBin, ['rm', '-f', ...ids], { timeoutMs: 60_000, maxBytes: 4096 });
  return ids.length;
}

export async function dockerHealthy(cfg: Config): Promise<boolean> {
  const r = await dockerExec(cfg.dockerBin, ['version', '--format', '{{.Server.Version}}'], { timeoutMs: 5000, maxBytes: 1024 });
  return r.code === 0;
}
