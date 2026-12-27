import { createHmac, timingSafeEqual } from 'node:crypto';

/** HMAC-SHA256(secret, timestamp + body) as lowercase hex. `timestamp` is unix seconds as a decimal string. */
export function sign(secret: string, timestamp: string, body: Buffer | string): string {
  const h = createHmac('sha256', secret);
  h.update(timestamp);
  h.update(body);
  return h.digest('hex');
}

export type VerifyResult = { ok: true } | { ok: false; reason: 'missing' | 'bad_timestamp' | 'expired' | 'bad_signature' | 'replay' };

/** Remembers signatures seen inside the replay window so an intercepted request cannot be re-sent. */
export class ReplayCache {
  private seen = new Map<string, number>();
  constructor(private ttlMs: number) {}
  /** Returns true when the signature is new (and records it). */
  add(sig: string, now: number): boolean {
    for (const [k, exp] of this.seen) if (exp <= now) this.seen.delete(k);
    if (this.seen.has(sig)) return false;
    this.seen.set(sig, now + this.ttlMs);
    return true;
  }
  get size(): number {
    return this.seen.size;
  }
}

export function verifyRequest(opts: {
  secret: string;
  timestamp: string | undefined;
  signature: string | undefined;
  body: Buffer;
  nowMs?: number;
  windowSec?: number;
  replay?: ReplayCache;
}): VerifyResult {
  const { secret, timestamp, signature, body } = opts;
  const now = opts.nowMs ?? Date.now();
  const windowMs = (opts.windowSec ?? 60) * 1000;
  if (!timestamp || !signature) return { ok: false, reason: 'missing' };
  if (!/^\d{9,12}$/.test(timestamp)) return { ok: false, reason: 'bad_timestamp' };
  if (Math.abs(now - Number(timestamp) * 1000) > windowMs) return { ok: false, reason: 'expired' };
  if (!/^[0-9a-f]{64}$/i.test(signature)) return { ok: false, reason: 'bad_signature' };
  const expected = Buffer.from(sign(secret, timestamp, body), 'hex');
  const given = Buffer.from(signature, 'hex');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: 'bad_signature' };
  if (opts.replay && !opts.replay.add(signature.toLowerCase(), now)) return { ok: false, reason: 'replay' };
  return { ok: true };
}
