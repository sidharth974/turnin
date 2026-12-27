import test from 'node:test';
import assert from 'node:assert/strict';
import { mapCompileStatus, mapRunStatus, parseCgroupStats } from '../../src/status.ts';
import { RunQueue } from '../../src/queue.ts';

const base = { exitCode: 0, timedOut: false, oomKills: 0, outputExceeded: false };
test('run status mapping', () => {
  assert.equal(mapRunStatus(base), 'ok');
  assert.equal(mapRunStatus({ ...base, exitCode: 1 }), 'runtime_error');
  assert.equal(mapRunStatus({ ...base, exitCode: 139 }), 'runtime_error');
  assert.equal(mapRunStatus({ ...base, exitCode: null, timedOut: true }), 'timeout');
  assert.equal(mapRunStatus({ ...base, exitCode: 137, oomKills: 1 }), 'memory');
  assert.equal(mapRunStatus({ ...base, exitCode: 1, stderr: 'Exception in thread "main" java.lang.OutOfMemoryError: Java heap space' }), 'memory');
  assert.equal(mapRunStatus({ ...base, exitCode: 1, stderr: 'MemoryError' }), 'memory');
  assert.equal(mapRunStatus({ ...base, exitCode: 137, outputExceeded: true }), 'runtime_error');
  assert.equal(mapRunStatus({ ...base, timedOut: true, oomKills: 3 }), 'timeout');
  assert.equal(mapRunStatus({ ...base, oomKills: 1 }), 'ok'); // a child was killed but the program succeeded
});
test('compile status mapping', () => {
  assert.equal(mapCompileStatus({ exitCode: 0, timedOut: false, oomKills: 0 }), null);
  assert.equal(mapCompileStatus({ exitCode: 1, timedOut: false, oomKills: 0 }), 'compile_error');
  assert.equal(mapCompileStatus({ exitCode: null, timedOut: true, oomKills: 0 }), 'timeout');
  assert.equal(mapCompileStatus({ exitCode: 137, timedOut: false, oomKills: 2 }), 'memory');
});
test('cgroup stats parsing (v2 and v1)', () => {
  assert.deepEqual(parseCgroupStats('v2\n1048576\nlow 0\nhigh 0\nmax 0\noom 1\noom_kill 1\n'), { peakBytes: 1048576, oomKills: 1 });
  assert.deepEqual(parseCgroupStats('v1\n2097152\noom_kill_disable 0\nunder_oom 0\noom_kill 0\n'), { peakBytes: 2097152, oomKills: 0 });
  assert.deepEqual(parseCgroupStats('garbage'), { peakBytes: null, oomKills: 0 });
});
test('queue honours the concurrency cap and bounded waiting room', async () => {
  const q = new RunQueue(2, 1);
  let active = 0;
  let peak = 0;
  const gates: Array<() => void> = [];
  const job = () =>
    new Promise<void>((resolve) => {
      active++;
      peak = Math.max(peak, active);
      gates.push(() => {
        active--;
        resolve();
      });
    });
  const p = [q.run(job), q.run(job), q.run(job)];
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(active, 2);
  assert.deepEqual(q.stats, { running: 2, queued: 1, concurrency: 2, max_queue: 1 });
  await assert.rejects(q.run(job), /queue_full/);
  gates.shift()!();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(active, 2);
  while (gates.length) gates.shift()!();
  await Promise.all(p);
  assert.equal(peak, 2);
  assert.equal(q.stats.running, 0);
});
