// Cohort similarity for one assignment (code: token winnowing, written: word shingling).
// Callers: the professor of the course (user JWT), or the service role / pg_cron (x-cron-secret).
// With an empty body and a cron/service caller it drains turnin.similarity_queue (oldest first, max 2 per call).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { authenticate, isCron, isServiceRole, serviceClient } from '../_shared/auth.ts';
import { json, readJson } from '../_shared/cors.ts';
import { badRequest, forbidden, HttpError, notFound } from '../_shared/errors.ts';
import { rateLimit } from '../_shared/ratelimit.ts';
import { handler, isUuid } from '../_shared/serve.ts';
import { analyzeCohort, buildStarter, concatFiles, type CohortItem } from '../_shared/similarity.ts';
import { configValue, storeSimilarity } from '../_shared/svc.ts';

const MAX_TOTAL_CHARS = 120_000_000;
const MAX_STORED_MATCHES = 3000;
const PAGE = 100;

interface SubRow {
  id: string;
  answer_text: string | null;
  code: { language?: string; files?: Record<string, string> } | null;
}

async function analyse(db: SupabaseClient, assignmentId: string) {
  const { data: a } = await db.from('assignments').select('id, kind, starter_files').eq('id', assignmentId).maybeSingle();
  if (!a) throw notFound();
  if (a.kind !== 'code' && a.kind !== 'written') throw badRequest('invalid_input');

  const items: CohortItem[] = [];
  let chars = 0;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('submissions')
      .select('id, answer_text, code')
      .eq('assignment_id', assignmentId)
      .neq('status', 'draft')
      .eq('excused', false)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw new HttpError(500, 'internal');
    for (const s of (data ?? []) as SubRow[]) {
      if (a.kind === 'code') {
        const files = s.code?.files;
        if (!files || typeof files !== 'object') continue;
        const { text } = concatFiles(files);
        chars += text.length;
        items.push({ id: s.id, kind: 'code', content: text, lang: s.code?.language });
      } else if (s.answer_text) {
        chars += s.answer_text.length;
        items.push({ id: s.id, kind: 'text', content: s.answer_text });
      }
    }
    if (chars > MAX_TOTAL_CHARS) throw new HttpError(413, 'cohort_too_large');
    if (!data || data.length < PAGE) break;
  }

  const starterFiles = a.kind === 'code' && a.starter_files && typeof a.starter_files === 'object' ? Object.values(a.starter_files as Record<string, unknown>).filter((v): v is string => typeof v === 'string') : [];
  // Starter code is language specific; use the most common language of the cohort for its tokenization.
  const langs = new Map<string, number>();
  for (const it of items) if (it.lang) langs.set(it.lang, (langs.get(it.lang) ?? 0) + 1);
  const topLang = [...langs.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
  const starter = starterFiles.length ? buildStarter(starterFiles, 'code', topLang) : undefined;

  const minScore = Math.min(1, Math.max(0.05, Number(await configValue<number>(db, 'similarity_min_score', 0.3)) || 0.3));
  const matches = analyzeCohort(items, { starter, minScore }).slice(0, MAX_STORED_MATCHES);
  const payload = matches.map((m) => ({
    submission_a: m.a,
    submission_b: m.b,
    score: Math.round(Math.min(1, m.score) * 10000) / 10000,
    kind: m.kind,
    // Offsets index into concatFiles(files) (files sorted by name, joined with "\n") for code, into answer_text for text.
    ranges: { a: m.rangesA, b: m.rangesB },
  }));
  const stored = payload.length ? await storeSimilarity(db, assignmentId, payload) : await storeSimilarity(db, assignmentId, []);
  return { submissions: items.length, matches: payload.length, stored };
}

Deno.serve(
  handler('turnin-similarity', async (req) => {
    const privileged = isCron(req) || isServiceRole(req);
    const body = (await readJson(req, 4096)) ?? {};
    const db = serviceClient();

    if (!privileged) {
      const { user } = await authenticate(req);
      rateLimit('similarity', user.id, 6, 3_600_000);
      if (!isUuid(body.assignment_id)) throw badRequest();
      const { data: a } = await db.from('assignments').select('course_id').eq('id', body.assignment_id).maybeSingle();
      if (!a) throw notFound();
      const { data: m } = await db.from('course_members').select('role').eq('course_id', a.course_id).eq('user_id', user.id).maybeSingle();
      if (!m || (m.role !== 'professor' && m.role !== 'ta')) throw forbidden();
      return json(await runOne(db, body.assignment_id));
    }

    if (body.assignment_id !== undefined) {
      if (!isUuid(body.assignment_id)) throw badRequest();
      return json(await runOne(db, body.assignment_id));
    }

    // Queue drain (cron). Claiming is atomic: only the invocation that flips queued -> running processes the row.
    const { data: queued } = await db.from('similarity_queue').select('id, assignment_id, attempts').eq('status', 'queued').order('requested_at').limit(2);
    const done: unknown[] = [];
    for (const q of queued ?? []) {
      const { data: claimed } = await db
        .from('similarity_queue')
        .update({ status: 'running', started_at: new Date().toISOString(), attempts: q.attempts + 1 })
        .eq('id', q.id)
        .eq('status', 'queued')
        .select('id');
      if (!claimed?.length) continue;
      try {
        done.push({ assignment_id: q.assignment_id, ...(await analyse(db, q.assignment_id)) });
      } catch (e) {
        const code = e instanceof HttpError ? e.code : 'internal';
        await db.from('similarity_queue').update({ status: q.attempts + 1 >= 3 ? 'failed' : 'queued', finished_at: new Date().toISOString(), error: code }).eq('id', q.id);
        done.push({ assignment_id: q.assignment_id, error: code });
      }
    }
    return json({ processed: done.length, runs: done });
  }),
);

/** Analyse and keep the queue row consistent when the run is triggered directly. */
async function runOne(db: SupabaseClient, assignmentId: string) {
  await db.from('similarity_queue').update({ status: 'running', started_at: new Date().toISOString() }).eq('assignment_id', assignmentId).eq('status', 'queued');
  try {
    return await analyse(db, assignmentId);
  } catch (e) {
    const code = e instanceof HttpError ? e.code : 'internal';
    await db.from('similarity_queue').update({ status: 'failed', finished_at: new Date().toISOString(), error: code }).eq('assignment_id', assignmentId).eq('status', 'running');
    throw e;
  }
}
