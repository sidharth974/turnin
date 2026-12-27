// Validates an uploaded object (size, extension, magic bytes, dangerous content) and flips the attachment to
// `ready` or `rejected` through turnin_private.finalize_attachment. Called by the client right after the upload.
import { authenticate, serviceClient } from '../_shared/auth.ts';
import { json, readJson } from '../_shared/cors.ts';
import { badRequest, forbidden, HttpError, notFound } from '../_shared/errors.ts';
import { checkFile } from '../_shared/file-checks.ts';
import { rateLimit } from '../_shared/ratelimit.ts';
import { handler, isUuid } from '../_shared/serve.ts';
import { finalizeAttachment } from '../_shared/svc.ts';

const HARD_MAX_BYTES = 60 * 1024 * 1024;

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

Deno.serve(
  handler('turnin-finalize', async (req) => {
    const { user } = await authenticate(req);
    rateLimit('finalize', user.id, 60, 60_000);
    const body = await readJson(req, 4096);
    if (!body || !isUuid(body.attachment_id)) throw badRequest();

    const db = serviceClient();
    const { data: att, error } = await db
      .from('attachments')
      .select('id, owner_id, scope, ref_id, bucket, path, name, size_bytes, status, reject_reason')
      .eq('id', body.attachment_id)
      .maybeSingle();
    if (error) throw new HttpError(500, 'internal');
    if (!att) throw notFound();
    if (att.owner_id !== user.id) throw forbidden();
    // Idempotent: a finished attachment just reports its state.
    if (att.status !== 'pending') return json({ attachment_id: att.id, status: att.status, reason: att.reject_reason ?? null });

    const reject = async (reason: string, code: string) => {
      await finalizeAttachment(db, { id: att.id, ok: false, reason: code });
      await db.storage.from(att.bucket).remove([att.path]).catch(() => undefined);
      return json({ attachment_id: att.id, status: 'rejected', reason, code });
    };

    let allowedExt: string[] | undefined;
    if (att.scope === 'submission') {
      const { data: a } = await db.from('assignments').select('settings').eq('id', att.ref_id).maybeSingle();
      const list = a?.settings?.allowed_ext;
      if (Array.isArray(list) && list.length) allowedExt = list.map(String);
    }

    // Fetch the stored object through a short signed URL and refuse oversized bodies before reading them.
    const { data: signed, error: sErr } = await db.storage.from(att.bucket).createSignedUrl(att.path, 60);
    if (sErr || !signed) return reject('The upload could not be found. Please try again.', 'object_missing');
    const res = await fetch(signed.signedUrl);
    if (!res.ok) return reject('The upload could not be found. Please try again.', 'object_missing');
    const declared = Math.min(Number(att.size_bytes) || 0, HARD_MAX_BYTES);
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > HARD_MAX_BYTES || (declared > 0 && len > declared)) {
      await res.body?.cancel();
      return reject('The file is larger than what was announced.', 'too_large');
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (declared > 0 && bytes.length > declared) return reject('The file is larger than what was announced.', 'too_large');

    const verdict = checkFile({ name: att.name, bytes, maxBytes: HARD_MAX_BYTES, allowedExt });
    if (!verdict.ok) return reject(verdict.reason, verdict.code);

    const sha256 = hex(await crypto.subtle.digest('SHA-256', bytes));
    await finalizeAttachment(db, { id: att.id, ok: true, size: bytes.length, sha256 });
    return json({ attachment_id: att.id, status: 'ready', mime: verdict.mime, size: bytes.length });
  }),
);
