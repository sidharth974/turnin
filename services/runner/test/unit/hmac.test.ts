import test from 'node:test';
import assert from 'node:assert/strict';
import { ReplayCache, sign, verifyRequest } from '../../src/hmac.ts';

const secret = 'x'.repeat(40);
const body = Buffer.from('{"language":"python"}');
const now = 1_800_000_000_000;
const ts = String(now / 1000);

test('valid signature passes', () => {
  const sig = sign(secret, ts, body);
  assert.deepEqual(verifyRequest({ secret, timestamp: ts, signature: sig, body, nowMs: now }), { ok: true });
});
test('signature is hmac(secret, ts + body) hex', () => {
  assert.equal(sign(secret, ts, body), sign(secret, ts, body.toString()));
  assert.match(sign(secret, ts, body), /^[0-9a-f]{64}$/);
});
test('tampered body, wrong secret and wrong timestamp fail', () => {
  const sig = sign(secret, ts, body);
  assert.equal(verifyRequest({ secret, timestamp: ts, signature: sig, body: Buffer.from('{"language":"c"}'), nowMs: now }).ok, false);
  assert.equal(verifyRequest({ secret: 'y'.repeat(40), timestamp: ts, signature: sig, body, nowMs: now }).ok, false);
  assert.equal(verifyRequest({ secret, timestamp: String(Number(ts) + 1), signature: sig, body, nowMs: now }).ok, false);
});
test('replay window is 60 s in both directions', () => {
  const sig = sign(secret, ts, body);
  const r = (offsetMs: number) => verifyRequest({ secret, timestamp: ts, signature: sig, body, nowMs: now + offsetMs });
  assert.equal(r(59_000).ok, true);
  const late = r(61_000);
  assert.deepEqual(late, { ok: false, reason: 'expired' });
  assert.deepEqual(r(-61_000), { ok: false, reason: 'expired' });
});
test('missing and malformed headers rejected', () => {
  assert.deepEqual(verifyRequest({ secret, timestamp: undefined, signature: 'a', body, nowMs: now }), { ok: false, reason: 'missing' });
  assert.deepEqual(verifyRequest({ secret, timestamp: 'abc', signature: 'a', body, nowMs: now }), { ok: false, reason: 'bad_timestamp' });
  assert.deepEqual(verifyRequest({ secret, timestamp: ts, signature: 'zz', body, nowMs: now }), { ok: false, reason: 'bad_signature' });
  assert.deepEqual(verifyRequest({ secret, timestamp: ts, signature: 'ab'.repeat(32).slice(0, 62), body, nowMs: now }), { ok: false, reason: 'bad_signature' });
});
test('exact replay of a valid request is rejected', () => {
  const replay = new ReplayCache(125_000);
  const sig = sign(secret, ts, body);
  const args = { secret, timestamp: ts, signature: sig, body, nowMs: now, replay };
  assert.equal(verifyRequest(args).ok, true);
  assert.deepEqual(verifyRequest(args), { ok: false, reason: 'replay' });
  // after expiry the cache forgets
  assert.equal(replay.add(sig, now + 200_000), true);
});
