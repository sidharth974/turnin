import { ApiError } from '@/lib/errors';

import { TelemetryCore, type TelemetryStorage, type TelemetryTransport } from '../telemetry-core';

function fakeStorage(): TelemetryStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), remove: async (k) => void data.delete(k) };
}

function transport(over: Partial<TelemetryTransport> = {}) {
  const log = { events: [] as unknown[][], revisions: [] as unknown[][], starts: 0 };
  const t: TelemetryTransport = {
    start: jest.fn(async () => {
      log.starts += 1;
      return 'sess-1';
    }),
    log: jest.fn(async (_s, ev) => void log.events.push(ev)),
    revision: jest.fn(async (_s, c, typed, blocked) => void log.revisions.push([c, typed, blocked])),
    ...over,
  };
  return { t, log };
}

let clock = 1_000_000;
const now = () => clock;

beforeEach(() => {
  jest.useFakeTimers();
  clock = 1_000_000;
});
afterEach(() => jest.useRealTimers());

describe('TelemetryCore', () => {
  it('starts one session and batches events and revisions in order', async () => {
    const { t, log } = transport();
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now });
    c.addTyped(40);
    c.addBlocked(120);
    c.addBlocked(30);
    c.addKeyBurst(55);
    c.snapshot({ files: { 'main.py': 'print(1)' } }, true);
    c.addRun();
    await c.flush();
    expect(log.starts).toBe(1);
    expect(log.events[0]!.map((e) => (e as { type: string }).type)).toEqual(['paste_blocked', 'paste_blocked', 'key_burst']);
    expect(log.revisions).toEqual([[{ files: { 'main.py': 'print(1)' } }, 40, 150]]);
    expect(log.events[1]!.map((e) => (e as { type: string }).type)).toEqual(['run']);
    expect(c.pending).toBe(0);
    expect(c.stats()).toMatchObject({ typed: 40, blocked: 150, pasteAttempts: 2 });
  });

  it('sends typed/blocked as deltas since the previous snapshot', async () => {
    const { t, log } = transport();
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now });
    c.addTyped(10);
    c.snapshot({ text: 'a' }, true);
    c.addTyped(5);
    c.snapshot({ text: 'ab' }, true);
    await c.flush();
    expect(log.revisions.map((r) => [r[1], r[2]])).toEqual([[10, 0], [5, 0]]);
  });

  it('skips automatic snapshots until activity and the interval passed, and unchanged content', () => {
    const { t } = transport();
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now, snapshotEveryMs: 20_000 });
    expect(c.snapshot({ text: 'x' })).toBe(false); // no activity
    c.addTyped(1);
    expect(c.snapshot({ text: 'x' })).toBe(false); // too early
    clock += 21_000;
    expect(c.snapshot({ text: 'x' })).toBe(true);
    clock += 21_000;
    c.markActivity();
    expect(c.snapshot({ text: 'x' })).toBe(false); // same content, nothing new
  });

  it('keeps events queued while offline, retries with backoff and delivers later', async () => {
    let up = false;
    const { t, log } = transport({
      log: jest.fn(async (_s, ev) => {
        if (!up) throw new ApiError('No connection.', null);
        log.events.push(ev);
      }),
    });
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now, baseBackoffMs: 1000, maxBackoffMs: 8000 });
    c.addBlocked(10);
    await c.flush();
    expect(c.pending).toBe(1);
    expect(c.stats().lastError).toBe('network');
    // backoff retry fires but still fails, delay doubles
    await jest.advanceTimersByTimeAsync(1100);
    expect(t.log).toHaveBeenCalledTimes(2);
    up = true;
    await jest.advanceTimersByTimeAsync(2100);
    expect(c.pending).toBe(0);
    expect(log.events).toHaveLength(1);
    expect(c.stats().lastError).toBeNull();
  });

  it('drops batches that can never succeed and stops after the deadline', async () => {
    const onPerm = jest.fn();
    const { t } = transport({ log: jest.fn(async () => { throw new ApiError('x', 'invalid_input'); }) });
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now, onPermanentFailure: onPerm });
    c.addBlocked(5);
    c.addBlocked(6);
    await c.flush();
    expect(onPerm).toHaveBeenCalledWith('invalid_input');
    expect(c.pending).toBe(0);

    const { t: t2 } = transport({ log: jest.fn(async () => { throw new ApiError('x', 'deadline_passed'); }) });
    const c2 = new TelemetryCore({ assignmentId: 'a1', transport: t2, now });
    c2.addBlocked(5);
    await c2.flush();
    expect(c2.pending).toBe(0);
    c2.addBlocked(5);
    await c2.flush();
    expect(t2.log).toHaveBeenCalledTimes(1); // stopped
  });

  it('starts a new session when the old one is gone', async () => {
    let first = true;
    const { t } = transport({
      log: jest.fn(async () => {
        if (first) {
          first = false;
          throw new ApiError('gone', 'not_found');
        }
      }),
    });
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now, baseBackoffMs: 500 });
    c.addBlocked(3);
    await c.flush();
    await jest.advanceTimersByTimeAsync(600);
    expect(t.start).toHaveBeenCalledTimes(2);
    expect(c.pending).toBe(0);
  });

  it('logs a blur only when every focus source is back, with its duration', () => {
    const { t } = transport();
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now });
    c.setFocused('app', true);
    c.setFocused('window', true);
    c.setFocused('window', false);
    clock += 30_000;
    c.setFocused('app', false); // still away
    c.setFocused('window', true);
    expect(c.pending).toBe(0);
    clock += 15_000;
    c.setFocused('app', true);
    expect(c.pending).toBe(1);
    expect(c.stats()).toMatchObject({ blurCount: 1, blurSeconds: 45 });
  });

  it('persists the queue and restores it in a new run', async () => {
    const storage = fakeStorage();
    const bad = transport({ log: jest.fn(async () => { throw new ApiError('offline', null); }) });
    const c1 = new TelemetryCore({ assignmentId: 'a1', transport: bad.t, storage, now });
    c1.addBlocked(77);
    c1.addTyped(9);
    await c1.flush();
    c1.dispose();
    expect(storage.data.get('turnin.telemetry.a1')).toContain('paste_blocked');

    const good = transport();
    const c2 = new TelemetryCore({ assignmentId: 'a1', transport: good.t, storage, now });
    await c2.restore();
    expect(c2.pending).toBe(1);
    c2.snapshot({ text: 'hi' }, true);
    await c2.flush();
    expect(good.log.events[0]![0]).toMatchObject({ type: 'paste_blocked', n: 77 });
    expect(good.log.revisions[0]![1]).toBe(9); // typed chars from the previous run are not lost
    expect(storage.data.has('turnin.telemetry.a1')).toBe(false);
  });

  it('counts the time an app was closed while away as one blur on restore', async () => {
    const storage = fakeStorage();
    storage.data.set('turnin.telemetry.a2', JSON.stringify({ q: [], typed: 0, blocked: 0, blurAt: clock - 90_000 }));
    const { t, log } = transport();
    const c = new TelemetryCore({ assignmentId: 'a2', transport: t, storage, now });
    await c.restore();
    await c.flush();
    expect(log.events[0]![0]).toMatchObject({ type: 'blur', n: 90 });
  });

  it('caps the queue', () => {
    const { t } = transport();
    const c = new TelemetryCore({ assignmentId: 'a1', transport: t, now, maxQueue: 5 });
    for (let i = 0; i < 20; i++) c.addKeyBurst(i);
    expect(c.pending).toBe(5);
  });
});
