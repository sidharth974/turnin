/**
 * Editor telemetry engine (pure; the transport and storage are injected so it is unit-tested without a network).
 *
 * It records what the student does while writing: typed characters, blocked paste attempts, focus loss with
 * duration, typing bursts and periodic revision snapshots, queues them (also offline, persisted) and ships them in
 * batches to `start_editor_session`, `log_editor_events` and `save_revision` with retry and exponential backoff.
 *
 * Honesty: this deters and records. Typed characters are counted from keystrokes inside our editor; the server
 * compares them with the text that appears in each revision and flags the difference. The professor decides.
 */
import { errorCode } from '@/lib/errors';
import type { LogEditorEvent, RevisionContent } from '@/types/db';

export type TelemetryTransport = {
  start: (assignmentId: string) => Promise<string>;
  log: (session: string, events: LogEditorEvent[]) => Promise<void>;
  revision: (session: string, content: RevisionContent, typed: number, blocked: number) => Promise<void>;
};

export type TelemetryStorage = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
};

type QueueItem = { k: 'e'; e: LogEditorEvent } | { k: 'r'; c: RevisionContent; typed: number; blocked: number };

export type TelemetryOptions = {
  assignmentId: string;
  transport: TelemetryTransport;
  storage?: TelemetryStorage;
  now?: () => number;
  /** Minimum gap between automatic snapshots while the student is active (ms). */
  snapshotEveryMs?: number;
  /** Largest number of queued items kept (oldest dropped first). */
  maxQueue?: number;
  /** Backoff after a failed flush (ms): doubles up to `maxBackoffMs`. */
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  /** Called when the queue becomes un-sendable for a permanent reason (deadline passed, closed). */
  onPermanentFailure?: (code: string) => void;
};

export type TelemetryStats = { typed: number; blocked: number; pasteAttempts: number; blurCount: number; blurSeconds: number; queued: number; lastError: string | null };

/** Errors that will never succeed on retry: the queue is dropped instead of looping. */
const PERMANENT = new Set(['deadline_passed', 'not_open', 'forbidden', 'not_member', 'invalid_input', 'too_many_revisions', 'unauthenticated']);

const MAX_EVENTS_PER_CALL = 100;
const MAX_BLUR_SECONDS = 3600;

export class TelemetryCore {
  private readonly o: Required<Omit<TelemetryOptions, 'storage' | 'onPermanentFailure'>> & Pick<TelemetryOptions, 'storage' | 'onPermanentFailure'>;
  private queue: QueueItem[] = [];
  private session: string | null = null;
  private starting: Promise<string> | null = null;
  private flushing: Promise<void> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private backoff = 0;
  private disposed = false;
  private stopped = false;

  // counters since the last snapshot (sent with the next revision) and totals for the UI
  private typedSince = 0;
  private blockedSince = 0;
  private totalTyped = 0;
  private totalBlocked = 0;
  private pasteAttempts = 0;
  private blurCount = 0;
  private blurSeconds = 0;
  private lastError: string | null = null;

  private focus: Record<string, boolean> = {};
  private blurredAt: number | null = null;
  private activeSince = false;
  private lastSnapshotAt = 0;
  private lastSnapshotKey: string | null = null;

  constructor(opts: TelemetryOptions) {
    this.o = {
      now: Date.now,
      snapshotEveryMs: 20_000,
      maxQueue: 500,
      baseBackoffMs: 1_500,
      maxBackoffMs: 60_000,
      ...opts,
    } as TelemetryCore['o'];
    this.lastSnapshotAt = this.o.now();
  }

  private get storageKey() {
    return `turnin.telemetry.${this.o.assignmentId}`;
  }

  // ------------------------------------------------------------------------------------------ persistence
  /** Load events queued by an earlier run that could not be delivered. Call once after construction. */
  async restore(): Promise<void> {
    if (!this.o.storage) return;
    try {
      const raw = await this.o.storage.get(this.storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as { q?: QueueItem[]; typed?: number; blocked?: number; blurAt?: number | null };
      if (Array.isArray(saved.q)) this.queue = [...saved.q.filter(isQueueItem), ...this.queue].slice(-this.o.maxQueue);
      this.typedSince += Number(saved.typed) > 0 ? Math.floor(Number(saved.typed)) : 0;
      this.blockedSince += Number(saved.blocked) > 0 ? Math.floor(Number(saved.blocked)) : 0;
      if (typeof saved.blurAt === 'number' && saved.blurAt > 0) {
        // the app was closed while away: count the time away (bounded) as one blur
        const secs = Math.min(MAX_BLUR_SECONDS, Math.round((this.o.now() - saved.blurAt) / 1000));
        if (secs >= 1) this.push({ k: 'e', e: { t: this.o.now(), type: 'blur', n: secs } });
      }
      await this.persist();
    } catch {
      // unreadable state is dropped
      await this.o.storage.remove(this.storageKey).catch(() => {});
    }
  }

  private async persist(): Promise<void> {
    if (!this.o.storage) return;
    try {
      if (this.queue.length === 0 && this.typedSince === 0 && this.blockedSince === 0 && this.blurredAt === null) {
        await this.o.storage.remove(this.storageKey);
      } else {
        await this.o.storage.set(this.storageKey, JSON.stringify({ q: this.queue, typed: this.typedSince, blocked: this.blockedSince, blurAt: this.blurredAt }));
      }
    } catch {
      // storage full / unavailable: keep going in memory
    }
  }

  private push(item: QueueItem) {
    this.queue.push(item);
    if (this.queue.length > this.o.maxQueue) this.queue.splice(0, this.queue.length - this.o.maxQueue);
    void this.persist();
  }

  // ------------------------------------------------------------------------------------------ recording
  addTyped(n: number): void {
    if (!(n > 0)) return;
    this.typedSince += n;
    this.totalTyped += n;
    this.activeSince = true;
  }

  /** A blocked paste/drop/bulk-insert attempt of `chars` characters. */
  addBlocked(chars: number): void {
    const c = Math.max(0, Math.floor(chars));
    this.blockedSince += c;
    this.totalBlocked += c;
    this.pasteAttempts += 1;
    this.activeSince = true;
    this.push({ k: 'e', e: { t: this.o.now(), type: 'paste_blocked', n: c } });
    this.scheduleFlush(300);
  }

  addKeyBurst(chars: number): void {
    this.push({ k: 'e', e: { t: this.o.now(), type: 'key_burst', n: Math.max(0, Math.floor(chars)) } });
    this.scheduleFlush(1000);
  }

  addRun(): void {
    this.push({ k: 'e', e: { t: this.o.now(), type: 'run', n: 1 } });
    this.scheduleFlush(1000);
  }

  markActivity(): void {
    this.activeSince = true;
  }

  /**
   * Report focus of one source (`window`, `app`, ...). A blur is logged only when ALL sources are focused again,
   * with its duration in seconds (moving between our own panels is not a blur).
   */
  setFocused(source: string, focused: boolean): void {
    const before = this.isFocused();
    this.focus[source] = focused;
    const after = this.isFocused();
    const t = this.o.now();
    if (before && !after) {
      this.blurredAt = t;
      void this.persist();
    } else if (!before && after && this.blurredAt !== null) {
      const secs = Math.min(MAX_BLUR_SECONDS, Math.max(1, Math.round((t - this.blurredAt) / 1000)));
      this.blurredAt = null;
      this.blurCount += 1;
      this.blurSeconds += secs;
      this.push({ k: 'e', e: { t, type: 'blur', n: secs } });
      this.scheduleFlush(1000);
    }
  }

  private isFocused(): boolean {
    return Object.values(this.focus).every(Boolean);
  }

  // ------------------------------------------------------------------------------------------ snapshots
  /**
   * Queue a revision of the current content. Automatic snapshots (`force = false`) are skipped unless the student
   * was active and `snapshotEveryMs` passed; `force` is for run / submit / blur / unload.
   */
  snapshot(content: RevisionContent, force = false): boolean {
    const now = this.o.now();
    const key = JSON.stringify(content);
    if (!force && (!this.activeSince || now - this.lastSnapshotAt < this.o.snapshotEveryMs)) return false;
    if (key === this.lastSnapshotKey && this.typedSince === 0 && this.blockedSince === 0) return false;
    this.push({ k: 'r', c: content, typed: this.typedSince, blocked: this.blockedSince });
    this.typedSince = 0;
    this.blockedSince = 0;
    this.lastSnapshotAt = now;
    this.lastSnapshotKey = key;
    this.activeSince = false;
    this.scheduleFlush(force ? 0 : 500);
    return true;
  }

  // ------------------------------------------------------------------------------------------ delivery
  private scheduleFlush(ms: number) {
    if (this.disposed || this.stopped) return;
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flush();
    }, Math.max(ms, this.backoff));
  }

  private async ensureSession(): Promise<string> {
    if (this.session) return this.session;
    if (!this.starting) {
      this.starting = this.o.transport.start(this.o.assignmentId).finally(() => {
        this.starting = null;
      });
    }
    this.session = await this.starting;
    return this.session;
  }

  /** Send everything queued. Safe to call repeatedly; concurrent calls share one run. Never throws. */
  flush(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.flushing) return this.flushing;
    this.flushing = this.run().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async run(): Promise<void> {
    while (this.queue.length > 0 && !this.disposed && !this.stopped) {
      const head = this.queue[0]!;
      try {
        const session = await this.ensureSession();
        if (head.k === 'e') {
          const batch: LogEditorEvent[] = [];
          for (const it of this.queue) {
            if (it.k !== 'e' || batch.length >= MAX_EVENTS_PER_CALL) break;
            batch.push(it.e);
          }
          await this.o.transport.log(session, batch);
          this.queue.splice(0, batch.length);
        } else {
          await this.o.transport.revision(session, head.c, head.typed, head.blocked);
          this.queue.shift();
        }
        this.backoff = 0;
        this.lastError = null;
        await this.persist();
      } catch (e) {
        const code = errorCode(e);
        this.lastError = code ?? 'network';
        if (code === 'not_found' && this.session) {
          // the session is gone (e.g. cleaned up): start a new one and retry the same item once
          this.session = null;
          this.backoff = this.o.baseBackoffMs;
          this.scheduleFlush(this.backoff);
          return;
        }
        if (code && PERMANENT.has(code)) {
          // Not retryable: drop the batch so the queue cannot jam, and tell the owner.
          this.queue.shift();
          await this.persist();
          this.o.onPermanentFailure?.(code);
          if (code === 'deadline_passed' || code === 'not_open' || code === 'unauthenticated' || code === 'forbidden' || code === 'not_member') {
            this.queue = [];
            this.stopped = true;
            await this.persist();
            return;
          }
          continue;
        }
        this.backoff = this.backoff ? Math.min(this.o.maxBackoffMs, this.backoff * 2) : this.o.baseBackoffMs;
        this.scheduleFlush(this.backoff);
        return;
      }
    }
  }

  /** Periodic driver (call every few seconds): takes the automatic snapshot and flushes. */
  tick(getContent: () => RevisionContent | null): void {
    if (this.disposed) return;
    const c = getContent();
    if (c) this.snapshot(c, false);
    if (this.queue.length > 0) void this.flush();
  }

  stats(): TelemetryStats {
    return { typed: this.totalTyped, blocked: this.totalBlocked, pasteAttempts: this.pasteAttempts, blurCount: this.blurCount, blurSeconds: this.blurSeconds, queued: this.queue.length, lastError: this.lastError };
  }

  get pending(): number {
    return this.queue.length;
  }

  dispose(): void {
    this.disposed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.persist();
  }
}

function isQueueItem(x: unknown): x is QueueItem {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  if (o.k === 'e') return !!o.e && typeof (o.e as { type?: unknown }).type === 'string';
  if (o.k === 'r') return !!o.c && typeof o.c === 'object' && typeof o.typed === 'number' && typeof o.blocked === 'number';
  return false;
}
