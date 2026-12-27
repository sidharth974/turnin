import { tooMany } from './errors.ts';

/**
 * In-memory sliding window. Edge isolates are short-lived and not shared, so this is a per-instance
 * brake against bursts, not a global quota; the DB-side RPCs keep their own limits.
 */
export class SlidingWindow {
  private hits = new Map<string, number[]>();
  constructor(
    public readonly limit: number,
    public readonly windowMs: number,
    private maxKeys = 5000,
  ) {}

  /** Records a hit when allowed. Returns retry-after seconds when blocked, otherwise 0. */
  take(key: string, now = Date.now()): number {
    const from = now - this.windowMs;
    const arr = (this.hits.get(key) ?? []).filter((t) => t > from);
    if (arr.length >= this.limit) {
      this.hits.set(key, arr);
      return Math.max(1, Math.ceil((arr[0]! + this.windowMs - now) / 1000));
    }
    arr.push(now);
    this.hits.set(key, arr);
    if (this.hits.size > this.maxKeys) this.gc(from);
    return 0;
  }

  private gc(from: number) {
    for (const [k, v] of this.hits) if (!v.length || v[v.length - 1]! <= from) this.hits.delete(k);
  }
}

const windows = new Map<string, SlidingWindow>();

/** Throws HttpError(429) when `userId` exceeded `limit` calls per `windowMs` for the named bucket. */
export function rateLimit(bucket: string, userId: string, limit: number, windowMs: number): void {
  const id = `${bucket}:${limit}:${windowMs}`;
  let w = windows.get(id);
  if (!w) windows.set(id, (w = new SlidingWindow(limit, windowMs)));
  const retry = w.take(userId);
  if (retry > 0) throw tooMany(retry);
}

/** Caps concurrent in-flight work per user (e.g. runner jobs). Call the returned release in `finally`. */
const inflight = new Map<string, number>();
export function acquireSlot(bucket: string, userId: string, max: number): () => void {
  const k = `${bucket}:${userId}`;
  const n = inflight.get(k) ?? 0;
  if (n >= max) throw tooMany(2);
  inflight.set(k, n + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const c = (inflight.get(k) ?? 1) - 1;
    if (c <= 0) inflight.delete(k);
    else inflight.set(k, c);
  };
}
