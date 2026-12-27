import { spawn } from 'node:child_process';

export interface ExecOptions {
  input?: string;
  timeoutMs: number;
  /** Per-stream cap. When exceeded the process is killed and `exceeded` is set. */
  maxBytes: number;
  /** Called once when the wall clock or output cap trips so the caller can kill the container. */
  onKill?: () => void;
}

export interface ExecResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  exceeded: boolean;
  ms: number;
}

/** Spawns a docker CLI command with strict output/time bounds. Never uses a shell. */
export function dockerExec(bin: string, args: string[], opts: ExecOptions): Promise<ExecResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let outBytes = 0;
    let errBytes = 0;
    let timedOut = false;
    let exceeded = false;
    let settled = false;

    const kill = () => {
      opts.onKill?.();
      child.kill('SIGKILL');
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, opts.timeoutMs);

    const collect = (chunks: Buffer[], size: () => number, add: (n: number) => void) => (d: Buffer) => {
      const room = opts.maxBytes - size();
      if (room > 0) {
        const slice = d.length > room ? d.subarray(0, room) : d;
        chunks.push(slice);
        add(slice.length);
      }
      if (d.length > room && !exceeded) {
        exceeded = true;
        kill();
      }
    };
    child.stdout.on('data', collect(out, () => outBytes, (n) => (outBytes += n)));
    child.stderr.on('data', collect(err, () => errBytes, (n) => (errBytes += n)));

    child.stdin.on('error', () => undefined); // EPIPE when the program does not read its stdin
    child.stdin.end(opts.input ?? '');

    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code,
        stdout: Buffer.concat(out).toString('utf8'),
        stderr: Buffer.concat(err).toString('utf8'),
        timedOut,
        exceeded,
        ms: Date.now() - started,
      });
    };
    child.on('error', (e) => {
      err.push(Buffer.from(String(e.message)));
      finish(null);
    });
    child.on('close', (code) => finish(code));
  });
}
