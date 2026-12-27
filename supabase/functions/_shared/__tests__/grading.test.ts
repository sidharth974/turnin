import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { clientResults, gradeTests, normaliseTests, type TestCase } from '../grading.ts';
import { callRunner, signRunnerRequest, type RunnerResult } from '../runner.ts';
import { buildMessages } from '../push.ts';
import { HttpError } from '../errors.ts';

const ok = (stdout: string, extra: Partial<RunnerResult> = {}): RunnerResult => ({ status: 'ok', stdout, stderr: '', exit_code: 0, time_ms: 5, memory_kb: 1000, compile_output: '', truncated: false, ...extra });
const tests: TestCase[] = [
  { id: 't1', name: 'sample', stdin: '1', expected_stdout: '2\n', is_hidden: false, points: 2, compare: 'trim' },
  { id: 't2', name: 'edge', stdin: 'secret-in', expected_stdout: 'secret-out', is_hidden: true, points: 3, compare: 'exact' },
  { id: 't3', name: 'big', stdin: 'x', expected_stdout: '1 2 3', is_hidden: true, points: 5, compare: 'tokens' },
];

test('scores per test with the configured comparison mode', async () => {
  const out = await gradeTests(tests, async (stdin) => ok(stdin === '1' ? '2  \n\n' : stdin === 'secret-in' ? 'secret-out' : '1\n2\n3'));
  assert.equal(out.passed, 3);
  assert.equal(out.score, 10);
  assert.equal(out.max_score, 10);
  assert.equal(out.status, 'ok');
});

test('partial credit, wrong answers keep status ok, runtime errors win in status', async () => {
  let n = 0;
  const out = await gradeTests(tests, async () => (++n === 1 ? ok('2') : n === 2 ? ok('nope') : ok('', { status: 'runtime_error', exit_code: 1, stderr: 'boom' })));
  assert.equal(out.passed, 1);
  assert.equal(out.score, 2);
  assert.equal(out.status, 'runtime_error');
  assert.equal(out.results[2]!.passed, false);
});

test('timeouts and memory are failures with severity ordering', async () => {
  const out = await gradeTests(tests, async (i) => (i === '1' ? ok('2') : i === 'x' ? ok('', { status: 'memory' }) : ok('', { status: 'timeout' })));
  assert.equal(out.status, 'timeout');
  assert.equal(out.score, 2);
});

test('compile error is reported once and skips the remaining runs', async () => {
  let calls = 0;
  const out = await gradeTests(tests, async () => (calls++, ok('', { status: 'compile_error', compile_output: 'main.c:1: error' })));
  assert.equal(calls, 1);
  assert.equal(out.status, 'compile_error');
  assert.equal(out.compile_output, 'main.c:1: error');
  assert.equal(out.passed, 0);
  assert.equal(out.results.length, 3);
});

test('hidden tests never carry stdin / expected / output; visible ones do', async () => {
  const out = await gradeTests(tests, async () => ok('2'));
  const [vis, hid] = [out.results[0]!, out.results[1]!];
  assert.equal(vis.expected_stdout, '2\n');
  assert.equal(vis.stdout, '2');
  assert.equal(hid.stdin, undefined);
  assert.equal(hid.expected_stdout, undefined);
  assert.equal(hid.stdout, undefined);
  assert.equal(hid.stderr, undefined);
});

test('clientResults strips hidden tests for students, reveals pass flag only when allowed', async () => {
  const out = await gradeTests(tests, async () => ok('2'));
  const hiddenOff = clientResults(out.results, { staff: false, showHidden: false });
  assert.deepEqual(hiddenOff[1], { id: 't2', is_hidden: true });
  const hiddenOn = clientResults(out.results, { staff: false, showHidden: true });
  assert.deepEqual(hiddenOn[1], { id: 't2', is_hidden: true, passed: false, status: 'ok' });
  const json = JSON.stringify(hiddenOff) + JSON.stringify(hiddenOn);
  for (const secret of ['secret-in', 'secret-out', '1 2 3', 'edge', 'big']) assert.ok(!json.includes(secret), secret);
  assert.equal(clientResults(out.results, { staff: true, showHidden: false }).length, 3);
});

test('budget guard aborts slow grading', async () => {
  let t = 0;
  await assert.rejects(
    gradeTests(tests, async () => ((t += 70_000), ok('2')), { budgetMs: 100_000, now: () => t }),
    (e) => e instanceof HttpError && e.status === 504,
  );
});

test('normaliseTests applies safe defaults', () => {
  const [t] = normaliseTests([{ id: 'a', name: null, stdin: null, expected_stdout: 'x', is_hidden: 'yes', points: '4', compare: 'weird' }]);
  assert.deepEqual(t, { id: 'a', name: 'test', stdin: '', expected_stdout: 'x', is_hidden: false, points: 4, compare: 'trim' });
});

test('runner signature equals the one the runner service verifies (HMAC-SHA256(ts + body))', async () => {
  const sig = await signRunnerRequest('s'.repeat(40), '1800000000', '{"a":1}');
  assert.equal(sig, createHmac('sha256', 's'.repeat(40)).update('1800000000{"a":1}').digest('hex'));
});

test('callRunner signs, retries on busy, maps failures', async () => {
  const seen: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  let n = 0;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen.push({ url, headers: init.headers as Record<string, string>, body: init.body as string });
    n++;
    if (n === 1) return new Response('{"error":"busy"}', { status: 503 });
    return new Response(JSON.stringify(ok('hi')), { status: 200 });
  }) as unknown as typeof fetch;
  const res = await callRunner({ url: 'https://runner.example/', secret: 'k'.repeat(40), fetchImpl, now: () => 1_800_000_000_000 }, { language: 'python', files: { 'main.py': 'print(1)' } });
  assert.equal(res.stdout, 'hi');
  assert.equal(seen.length, 2);
  assert.equal(seen[0]!.url, 'https://runner.example/run');
  assert.equal(seen[0]!.headers['x-turnin-ts'], '1800000000');
  assert.equal(seen[0]!.headers['x-turnin-sig'], createHmac('sha256', 'k'.repeat(40)).update('1800000000' + seen[0]!.body).digest('hex'));

  const bad = (status: number, body = '{}') => (async () => new Response(body, { status })) as unknown as typeof fetch;
  await assert.rejects(callRunner({ url: 'http://r', secret: 'k', fetchImpl: bad(400, '{"error":"unknown_language"}') }, { language: 'x', files: {} }), (e) => e instanceof HttpError && e.code === 'unknown_language');
  await assert.rejects(callRunner({ url: 'http://r', secret: 'k', fetchImpl: bad(401) }, { language: 'x', files: {} }), (e) => e instanceof HttpError && e.status === 502);
  const down = (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch;
  await assert.rejects(callRunner({ url: 'http://r', secret: 'k', fetchImpl: down }, { language: 'x', files: {} }), (e) => e instanceof HttpError && e.code === 'runner_unavailable');
});

test('push messages: one per device, invalid tokens skipped, bounded size', () => {
  const msgs = buildMessages(
    [{ id: 'n1', user_id: 'u1', kind: 'graded', title: 'T'.repeat(500), body: 'b', ref: { type: 'assignment', id: 'a' } }, { id: 'n2', user_id: 'u2', kind: 'x', title: 'y', body: null, ref: {} }],
    new Map([['u1', ['ExponentPushToken[abc]', 'not-a-token', 'ExpoPushToken[def]']]]),
  );
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0]!.message.title.length, 120);
  assert.deepEqual(msgs[0]!.message.data.ref, { type: 'assignment', id: 'a' });
  assert.equal(msgs[1]!.notificationId, 'n1');
});
