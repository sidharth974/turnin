import test from 'node:test';
import assert from 'node:assert/strict';
import { acquireSlot, SlidingWindow } from '../ratelimit.ts';
import { fromRpcError, HttpError } from '../errors.ts';

test('sliding window blocks after limit and recovers', () => {
  const w = new SlidingWindow(3, 1000);
  assert.equal(w.take('u', 0), 0);
  assert.equal(w.take('u', 100), 0);
  assert.equal(w.take('u', 200), 0);
  assert.equal(w.take('u', 300), 1);
  assert.equal(w.take('other', 300), 0);
  assert.equal(w.take('u', 1001), 0);
});
test('concurrency slots', () => {
  const r1 = acquireSlot('t', 'u1', 2);
  const r2 = acquireSlot('t', 'u1', 2);
  assert.throws(() => acquireSlot('t', 'u1', 2), (e) => e instanceof HttpError && e.status === 429);
  r1();
  r1(); // idempotent
  const r3 = acquireSlot('t', 'u1', 2);
  r2();
  r3();
});
test('rpc errors map to stable codes', () => {
  assert.equal(fromRpcError({ message: 'deadline_passed' }).status, 409);
  assert.equal(fromRpcError({ message: 'forbidden' }).status, 403);
  assert.equal(fromRpcError({ message: 'not_member' }).code, 'not_member');
  const unknown = fromRpcError({ message: 'duplicate key value violates unique constraint "x"' });
  assert.equal(unknown.code, 'internal');
  assert.equal(unknown.status, 500);
});
