// Deletes the caller's Turnin data (files, profile and everything that cascades from it) and then the auth user,
// but only when the user has no Opinion Threads profile: the auth account is shared between the two apps.
import { authenticate, serviceClient } from '../_shared/auth.ts';
import { json, readJson } from '../_shared/cors.ts';
import { badRequest, conflict, HttpError } from '../_shared/errors.ts';
import { rateLimit } from '../_shared/ratelimit.ts';
import { handler } from '../_shared/serve.ts';

const BUCKETS = ['turnin-submissions', 'turnin-materials'] as const;

Deno.serve(
  handler('turnin-delete-account', async (req) => {
    const { user } = await authenticate(req);
    rateLimit('delete-account', user.id, 3, 3_600_000);
    const body = await readJson(req, 1024);
    if (!body || body.confirm !== 'DELETE') throw badRequest('confirmation_required');

    const db = serviceClient();

    // Courses and their student data belong to the institution: the owner must hand them over first.
    const { count: owned } = await db.from('courses').select('id', { count: 'exact', head: true }).eq('owner_id', user.id);
    if ((owned ?? 0) > 0) throw conflict('owns_courses');

    // 1. stored files (paths are {uid}/{attachment_id}/{filename}); keep going until none are left
    for (;;) {
      const { data: rows, error } = await db.from('attachments').select('id, bucket, path').eq('owner_id', user.id).limit(500);
      if (error) throw new HttpError(500, 'internal');
      if (!rows?.length) break;
      for (const bucket of BUCKETS) {
        const paths = rows.filter((r: { bucket: string }) => r.bucket === bucket).map((r: { path: string }) => r.path);
        for (let i = 0; i < paths.length; i += 100) await db.storage.from(bucket).remove(paths.slice(i, i + 100));
      }
      const { error: dErr } = await db.from('attachments').delete().in('id', rows.map((r: { id: string }) => r.id));
      if (dErr) throw new HttpError(409, 'has_dependent_data');
    }

    // 2. profile: submissions, memberships, doubts, push tokens, notifications ... cascade from it
    const { error: pErr } = await db.from('profiles').delete().eq('id', user.id);
    if (pErr) throw new HttpError(409, pErr.code === '23503' ? 'has_dependent_data' : 'internal');

    // 3. the shared auth user, unless the same account is used by Opinion Threads. Existence check only;
    //    when it cannot be determined we keep the auth user (never destroy the other app's account by accident).
    let hasOther = true;
    const other = await db.schema('public').from('profiles').select('id').eq('id', user.id).maybeSingle();
    if (!other.error) hasOther = !!other.data;
    let authDeleted = false;
    if (!hasOther) {
      const { error } = await db.auth.admin.deleteUser(user.id);
      if (error) throw new HttpError(500, 'internal');
      authDeleted = true;
    }
    return json({ deleted: true, auth_deleted: authDeleted });
  }),
);
