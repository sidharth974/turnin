import { Platform } from 'react-native';

import { ApiError, errorCode, errorMessage } from '@/lib/errors';
import { supabase, supabaseRaw, SUPABASE_URL } from '@/lib/supabase';

/** Turn anything thrown (PostgREST error, FunctionsHttpError, fetch failure) into an `ApiError`. */
export function normalizeError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  const status = e && typeof e === 'object' ? ((e as { status?: number }).status ?? undefined) : undefined;
  return new ApiError(errorMessage(e), errorCode(e), status);
}

/**
 * Call a `turnin.<name>` RPC (SECURITY DEFINER). Throws `ApiError` with a human `message` and stable `appCode`.
 * `args` keys are the SQL parameter names including the `p_` prefix (see docs/ARCHITECTURE.md section 3).
 */
export async function rpc<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args ?? {});
  if (error) throw normalizeError(error);
  return data as T;
}

/** Start a read on a `turnin.v_*` view. Chain filters/order, then pass to `readRows` / `readOne` (or `await` it). */
export function view(name: string) {
  return supabase.from(name).select('*');
}

type Thenable<T> = PromiseLike<{ data: T | null; error: unknown }>;

/** Await a view query and return its rows (throws `ApiError`). */
export async function readRows<T>(q: unknown): Promise<T[]> {
  const { data, error } = await (q as Thenable<T[]>);
  if (error) throw normalizeError(error);
  return (data ?? []) as T[];
}

/** Await a view query expected to yield at most one row (use `.limit(1)`/`.eq(id)`); null when none. */
export async function readOne<T>(q: unknown): Promise<T | null> {
  const rows = await readRows<T>(q);
  return rows[0] ?? null;
}

/** Call an edge function `turnin-*` with the user's JWT. Returns the parsed JSON body; throws `ApiError`. */
export async function invokeFn<T = unknown>(name: string, body?: unknown): Promise<T> {
  const { data, error } = await supabaseRaw.functions.invoke(name, { body: (body ?? {}) as Record<string, unknown> });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    let payload: { error?: string; message?: string } | null = null;
    if (ctx && typeof ctx.json === 'function') payload = await ctx.json().catch(() => null);
    const raw = payload?.error ?? payload?.message ?? (error as Error).message;
    throw normalizeError({ message: raw, status: (ctx as Response | undefined)?.status });
  }
  return data as T;
}

// ---------------------------------------------------------------------------------------------------------------
// Uploads
// ---------------------------------------------------------------------------------------------------------------

export type UploadScope = 'submission' | 'assignment' | 'post' | 'doubt' | 'group';

/** A file chosen by the user. On native pass `uri`; on web pass `blob` (a `File`) (a `uri` is fetched as a fallback). */
export type PickedFile = { name: string; mime: string; size: number; uri?: string; blob?: Blob };

type Slot = { attachment_id: string; bucket: string; path: string };
type FinalizeResult = { status: 'ready' | 'rejected'; reason?: string };

function xhrUpload(opts: {
  url: string;
  token: string;
  anon: string;
  file: PickedFile;
  body: Blob | null;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append('cacheControl', '3600');
    if (opts.body) form.append('', opts.body, opts.file.name);
    else form.append('', { uri: opts.file.uri, name: opts.file.name, type: opts.file.mime } as unknown as Blob);
    xhr.open('POST', opts.url);
    xhr.setRequestHeader('Authorization', `Bearer ${opts.token}`);
    xhr.setRequestHeader('apikey', opts.anon);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && opts.onProgress) opts.onProgress(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        opts.onProgress?.(1);
        resolve();
      } else {
        let msg = '';
        try {
          msg = JSON.parse(xhr.responseText)?.message ?? '';
        } catch {
          // ignore
        }
        reject(normalizeError({ message: /exceeded|too large|payload/i.test(msg) ? 'file_too_large' : msg || `upload failed (${xhr.status})`, status: xhr.status }));
      }
    };
    xhr.onerror = () => reject(normalizeError({ message: 'network request failed' }));
    xhr.onabort = () => reject(normalizeError({ message: 'upload cancelled' }));
    if (opts.signal) {
      if (opts.signal.aborted) return reject(normalizeError({ message: 'upload cancelled' }));
      opts.signal.addEventListener('abort', () => xhr.abort());
    }
    xhr.send(form);
  });
}

/**
 * Full upload pipeline: `create_upload_slot` RPC -> storage upload with progress -> `turnin-finalize` edge function
 * (validates size, extension, magic bytes, dangerous content) -> resolves with the attachment id (status `ready`),
 * which you then pass to the RPC that attaches it (`save_draft`, `create_post`, ...). Rejects with an `ApiError`
 * (`appCode` e.g. `file_rejected`, `file_too_large`, `invalid_mime`) if any stage fails.
 */
export async function uploadAttachment(args: {
  scope: UploadScope;
  /** assignment id for `submission`; course id for `assignment`/`post`/`doubt`; group id for `group`. */
  ref: string;
  file: PickedFile;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const { scope, ref, file, onProgress, signal } = args;
  const slot = await rpc<Slot>('create_upload_slot', {
    p_scope: scope,
    p_ref: ref,
    p_filename: file.name,
    p_mime: file.mime,
    p_size: file.size,
  });
  if (!SUPABASE_URL) throw new ApiError(errorMessage('network request failed'), null);
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(errorMessage('unauthenticated'), 'unauthenticated');

  let body: Blob | null = file.blob ?? null;
  if (!body && Platform.OS === 'web' && file.uri) body = await (await fetch(file.uri)).blob();

  const objectPath = slot.path.split('/').map(encodeURIComponent).join('/');
  await xhrUpload({
    url: `${SUPABASE_URL}/storage/v1/object/${slot.bucket}/${objectPath}`,
    token,
    anon: (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string) ?? '',
    file,
    body,
    onProgress,
    signal,
  });
  const res = await invokeFn<FinalizeResult>('turnin-finalize', { attachment_id: slot.attachment_id });
  if (res.status !== 'ready') {
    throw new ApiError(res.reason ? `That file was rejected: ${res.reason}` : errorMessage('file_rejected'), 'file_rejected');
  }
  return slot.attachment_id;
}

/** Short-lived (5 min) signed URL for a private storage object. */
export async function signedUrl(bucket: string, path: string, seconds = 300): Promise<string> {
  const { data, error } = await supabaseRaw.storage.from(bucket).createSignedUrl(path, seconds);
  if (error || !data) throw normalizeError(error ?? { message: 'not_found' });
  return data.signedUrl;
}
