// A fake Supabase auth session: supabase-js never verifies the JWT signature client side.
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

export const FAKE_URL = 'https://preview.invalid';
export const FAKE_ANON_KEY = 'preview-anon-key';
/** supabase-js default storage key: `sb-<first label of the hostname>-auth-token`. */
export const STORAGE_KEY = `sb-${new URL(FAKE_URL).hostname.split('.')[0]}-auth-token`;

export function makeSession(me) {
  const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 24 * 3600;
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: me.id, email: me.email, role: 'authenticated', aud: 'authenticated', exp, iat: Math.floor(Date.now() / 1000) })}.${b64('preview-signature')}`;
  const user = { id: me.id, aud: 'authenticated', role: 'authenticated', email: me.email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: me.full_name }, created_at: new Date(Date.now() - 90 * 864e5).toISOString() };
  return { access_token: jwt, refresh_token: 'preview-refresh-token', expires_in: 10 * 365 * 24 * 3600, expires_at: exp, token_type: 'bearer', user };
}
