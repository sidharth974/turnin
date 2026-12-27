// Delivers unsent rows of turnin.notifications through the Expo push API. Called every minute by pg_cron
// (via pg_net) with header x-cron-secret, or with the service-role key.
//   1. release stale claims, 2. claim a batch atomically, 3. send in chunks of 100, 4. record tickets,
//   5. prune tokens Expo reports as dead, 6. check receipts of tickets older than 15 minutes.
import { env, isCron, isServiceRole, serviceClient } from '../_shared/auth.ts';
import { json } from '../_shared/cors.ts';
import { forbidden } from '../_shared/errors.ts';
import { handler } from '../_shared/serve.ts';
import { buildMessages, type PushNotification } from '../_shared/push.ts';

const EXPO_SEND = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS = 'https://exp.host/--/api/v2/push/getReceipts';
const BATCH = 200;
const STALE_CLAIM_MS = 10 * 60_000;
const MAX_AGE_MS = 24 * 3_600_000;

type Ticket = { status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } };
type Receipt = { status: 'ok' | 'error'; message?: string; details?: { error?: string } };

const expoHeaders = () => {
  const h: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate' };
  const t = env('EXPO_ACCESS_TOKEN');
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
};

async function expo<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: expoHeaders(), body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`expo_${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

Deno.serve(
  handler('turnin-push', async (req) => {
    if (!isCron(req) && !isServiceRole(req)) throw forbidden();
    const db = serviceClient();
    const summary = { claimed: 0, sent: 0, failed: 0, pruned: 0, receipts_checked: 0, no_tokens: 0 };
    const iso = (ms: number) => new Date(Date.now() - ms).toISOString();

    // 1. a claim older than 10 minutes without push_sent_at means the previous invocation crashed
    await db.from('notifications').update({ push_claimed_at: null }).is('push_sent_at', null).lt('push_claimed_at', iso(STALE_CLAIM_MS)).gt('created_at', iso(MAX_AGE_MS));

    // 2. claim atomically: the UPDATE only returns rows this invocation flipped
    const { data: candidates } = await db.from('notifications').select('id').is('push_claimed_at', null).gt('created_at', iso(MAX_AGE_MS)).order('created_at').limit(BATCH);
    const ids = (candidates ?? []).map((c: { id: string }) => c.id);
    let claimed: PushNotification[] = [];
    if (ids.length) {
      const { data } = await db.from('notifications').update({ push_claimed_at: new Date().toISOString() }).in('id', ids).is('push_claimed_at', null).select('id, user_id, kind, title, body, ref');
      claimed = (data ?? []) as PushNotification[];
    }
    summary.claimed = claimed.length;

    if (claimed.length) {
      const userIds = [...new Set(claimed.map((n) => n.user_id))];
      const { data: tokenRows } = await db.from('push_tokens').select('token, user_id').in('user_id', userIds);
      const tokensByUser = new Map<string, string[]>();
      for (const r of (tokenRows ?? []) as { token: string; user_id: string }[]) tokensByUser.set(r.user_id, [...(tokensByUser.get(r.user_id) ?? []), r.token]);

      const messages = buildMessages(claimed, tokensByUser);
      summary.no_tokens = claimed.filter((n) => !tokensByUser.has(n.user_id)).length;
      const dead = new Set<string>();
      const tickets: { ticket_id: string; token: string; notification_id: string }[] = [];
      const failedNotifications = new Set<string>();

      for (let i = 0; i < messages.length; i += 100) {
        const chunk = messages.slice(i, i + 100);
        try {
          const res = await expo<Ticket[]>(EXPO_SEND, chunk.map((m) => m.message));
          res.forEach((t, idx) => {
            const m = chunk[idx];
            if (!m) return;
            if (t.status === 'ok') {
              summary.sent++;
              if (t.id) tickets.push({ ticket_id: t.id, token: m.message.to, notification_id: m.notificationId });
            } else {
              summary.failed++;
              if (t.details?.error === 'DeviceNotRegistered') dead.add(m.message.to);
            }
          });
        } catch {
          // Expo unreachable / rate limited: give these notifications back so the next tick retries them.
          summary.failed += chunk.length;
          for (const m of chunk) failedNotifications.add(m.notificationId);
        }
      }

      const sentIds = claimed.map((n) => n.id).filter((id) => !failedNotifications.has(id));
      if (sentIds.length) await db.from('notifications').update({ push_sent_at: new Date().toISOString() }).in('id', sentIds);
      if (failedNotifications.size) await db.from('notifications').update({ push_claimed_at: null }).in('id', [...failedNotifications]);
      if (tickets.length) await db.from('push_tickets').insert(tickets); // optional table, errors ignored when absent
      if (dead.size) {
        await db.from('push_tokens').delete().in('token', [...dead]);
        summary.pruned += dead.size;
      }
    }

    // 6. receipts: Expo reports delivery errors (e.g. DeviceNotRegistered) a few minutes after sending
    const { data: pending, error: pErr } = await db.from('push_tickets').select('ticket_id, token').lt('created_at', iso(15 * 60_000)).limit(300);
    if (!pErr && pending?.length) {
      try {
        const receipts = await expo<Record<string, Receipt>>(EXPO_RECEIPTS, { ids: pending.map((p: { ticket_id: string }) => p.ticket_id) });
        const deadTokens: string[] = [];
        for (const p of pending as { ticket_id: string; token: string }[]) {
          const r = receipts[p.ticket_id];
          if (r?.status === 'error' && r.details?.error === 'DeviceNotRegistered') deadTokens.push(p.token);
        }
        const done = (pending as { ticket_id: string }[]).filter((p) => receipts[p.ticket_id]).map((p) => p.ticket_id);
        if (deadTokens.length) {
          await db.from('push_tokens').delete().in('token', deadTokens);
          summary.pruned += deadTokens.length;
        }
        if (done.length) await db.from('push_tickets').delete().in('ticket_id', done);
        summary.receipts_checked = done.length;
        // forget tickets Expo no longer knows (receipts expire after 24 h)
        await db.from('push_tickets').delete().lt('created_at', iso(MAX_AGE_MS));
      } catch {
        /* retried next tick */
      }
    }
    return json(summary);
  }),
);
