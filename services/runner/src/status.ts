import type { RunStatus } from './types.ts';

const MEMORY_HINT = /(OutOfMemoryError|MemoryError|std::bad_alloc|Cannot allocate memory|out of memory|fatal error: runtime: out of memory|heap out of memory|JavaScript heap)/i;

export interface RunOutcome {
  exitCode: number | null;
  timedOut: boolean;
  oomKills: number;
  outputExceeded: boolean;
  stderr?: string;
}

/** Maps a finished run phase to the contract status. */
export function mapRunStatus(o: RunOutcome): RunStatus {
  if (o.timedOut) return 'timeout';
  const failed = o.exitCode !== 0;
  if (failed && (o.oomKills > 0 || (o.stderr !== undefined && MEMORY_HINT.test(o.stderr)))) return 'memory';
  if (o.outputExceeded) return 'runtime_error';
  return failed ? 'runtime_error' : 'ok';
}

export function mapCompileStatus(o: { exitCode: number | null; timedOut: boolean; oomKills: number }): RunStatus | null {
  if (o.timedOut) return 'timeout';
  if (o.exitCode === 0) return null;
  if (o.oomKills > 0) return 'memory';
  return 'compile_error';
}

export interface CgroupStats {
  peakBytes: number | null;
  oomKills: number;
}

/** Parses the output of the stats probe: "v2|v1\n<peak bytes>\n<memory.events / oom_control lines>". */
export function parseCgroupStats(text: string): CgroupStats {
  const lines = text.split('\n').map((l) => l.trim());
  const peakLine = lines[1] ?? '';
  const peak = /^\d+$/.test(peakLine) ? Number(peakLine) : null;
  let oom = 0;
  for (const l of lines.slice(2)) {
    const m = /^oom_kill\s+(\d+)$/.exec(l);
    if (m) oom = Math.max(oom, Number(m[1]));
  }
  return { peakBytes: peak, oomKills: oom };
}

export const STATS_PROBE = [
  'if [ -f /sys/fs/cgroup/memory.events ]; then',
  '  echo v2;',
  '  if [ -f /sys/fs/cgroup/memory.peak ]; then cat /sys/fs/cgroup/memory.peak; else cat /sys/fs/cgroup/memory.current; fi;',
  '  cat /sys/fs/cgroup/memory.events;',
  'else',
  '  echo v1;',
  '  cat /sys/fs/cgroup/memory/memory.max_usage_in_bytes;',
  '  cat /sys/fs/cgroup/memory/memory.oom_control;',
  'fi',
].join(' ');
