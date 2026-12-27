// The fake Supabase backend living at https://preview.invalid: REST views, RPCs, auth, storage, edge functions.
import { queryView } from './postgrest.mjs';
import { makeSession } from './session.mjs';

const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n' +
  '4 0 obj<</Length 56>>stream\nBT /F1 18 Tf 30 100 Td (Preview attachment) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const SVG = (label) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#ece8df"/><g fill="#8a8578" font-family="sans-serif" font-size="22"><text x="40" y="70">${label}</text></g><g stroke="#b8b2a3" stroke-width="2"><path d="M40 120h560M40 160h520M40 200h540M40 240h470M40 280h530"/></g></svg>`);

/** Debug aid: PREVIEW_FAIL_VIEWS=v_courses,v_agenda makes those views answer 500 (to preview error states). */
const FAIL_VIEWS = new Set((process.env.PREVIEW_FAIL_VIEWS ?? '').split(',').filter(Boolean));
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range, content-type', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,HEAD,OPTIONS' };
const json = (status, body, extra = {}) => ({ status, headers: { ...CORS, 'content-type': 'application/json', ...extra }, body: body === undefined ? '' : JSON.stringify(body) });

/**
 * @param {{ fixtures: any, role: string, theme: 'light'|'dark', accent: string }} o
 * `role` is one of the harness roles; anon/new/pending/broken are the auth-state screens.
 */
export function createBackend({ fixtures, role, theme, accent }) {
  const dataRole = role === 'student' || role === 'student-idle' ? 'student' : role === 'admin' ? 'admin' : 'prof';
  const tables = fixtures.buildTables(dataRole, theme, accent);
  if (role === 'prof-new') for (const k of ['v_courses', 'v_assignments', 'v_roster', 'v_course_members', 'v_submissions', 'v_doubts', 'v_regrades', 'v_cases', 'v_agenda', 'v_notifications', 'v_grade_book', 'v_class_health']) tables[k] = [];
  if (role === 'prof-zero') {
    // Everything graded and answered, nothing waiting.
    tables.v_assignments = tables.v_assignments.map((a) => ({ ...a, graded_count: a.submitted_count }));
    tables.v_doubts = tables.v_doubts.map((d) => ({ ...d, status: 'resolved' }));
    tables.v_regrades = tables.v_regrades.map((r) => ({ ...r, status: 'accepted' }));
    tables.v_cases = tables.v_cases.map((c) => ({ ...c, status: 'resolved' }));
    tables.v_notifications = [];
  }
  if (role === 'student-idle') {
    tables.v_assignments = tables.v_assignments.map((a) => ({ ...a, my_status: a.my_status === 'missing' || a.my_status === 'draft' || a.my_status === 'returned' ? 'submitted' : a.my_status }));
    tables.v_my_stats = tables.v_my_stats.map((s) => ({ ...s, due_this_week: 0, open_doubts: 0 }));
  }
  if (role === 'new') tables.v_me = [];
  if (role === 'pending') tables.v_me = [{ ...tables.v_me[0], status: 'pending' }];
  const ctx = { role: dataRole, theme, accent, tables };
  const me = tables.v_me[0] ?? fixtures.meFor('prof', theme, accent);
  const session = makeSession({ id: me.id, email: me.email, full_name: me.full_name });
  const calls = [];

  function handle({ method, url, headers, body }) {
    const u = new URL(url);
    const p = u.pathname;
    if (method === 'OPTIONS') return { status: 204, headers: { ...CORS, 'access-control-allow-headers': headers['access-control-request-headers'] ?? '*', 'access-control-max-age': '86400' }, body: '' };

    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = decodeURIComponent(p.slice('/rest/v1/rpc/'.length));
      let args = {};
      try { args = body ? JSON.parse(body) : {}; } catch { /* ignore */ }
      calls.push(`rpc ${fn}`);
      try { return json(200, fixtures.handleRpc(fn, args, ctx) ?? null); } catch (e) { return json(400, { code: e.code ?? 'P0001', message: e.message, details: null, hint: null }); }
    }
    if (p.startsWith('/rest/v1/')) {
      const view = decodeURIComponent(p.slice('/rest/v1/'.length));
      if (headers['accept-profile'] && headers['accept-profile'] !== 'turnin') return json(406, { code: 'PGRST106', message: `Invalid schema: ${headers['accept-profile']}` });
      calls.push(`view ${view}`);
      if (FAIL_VIEWS.has(view)) return json(500, { code: 'XX000', message: `preview: ${view} forced to fail (PREVIEW_FAIL_VIEWS)` });
      if (role === 'broken' && view === 'v_me') return json(500, { code: 'XX000', message: 'preview: simulated profile load failure' });
      if (method === 'POST' || method === 'PATCH' || method === 'DELETE') return json(405, { code: '42501', message: `permission denied for view ${view} (clients never write tables)` });
      const r = queryView(tables, view, u.searchParams, { method, prefer: headers.prefer ?? '', accept: headers.accept ?? '' });
      return json(r.status, r.body === null ? undefined : r.body, r.headers ?? {});
    }
    if (p === '/auth/v1/user') return json(200, session.user);
    if (p === '/auth/v1/token') return json(200, session);
    if (p === '/auth/v1/logout') return { status: 204, headers: CORS, body: '' };
    if (p.startsWith('/auth/v1/')) return json(200, {});
    if (p.startsWith('/functions/v1/')) {
      const name = p.slice('/functions/v1/'.length);
      calls.push(`fn ${name}`);
      let args = {};
      try { args = body ? JSON.parse(body) : {}; } catch { /* ignore */ }
      return json(200, fixtures.handleFunction(name, args));
    }
    if (p.startsWith('/storage/v1/object/sign/')) return json(200, { signedURL: `${p.replace('/storage/v1', '')}?token=preview` });
    if (p.startsWith('/storage/v1/object/')) {
      if (method === 'POST' || method === 'PUT') return json(200, { Key: p.replace('/storage/v1/object/', ''), Id: 'preview' });
      const name = decodeURIComponent(p.split('/').pop() ?? 'file');
      if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return { status: 200, headers: { ...CORS, 'content-type': 'image/svg+xml' }, body: SVG(name) };
      return { status: 200, headers: { ...CORS, 'content-type': 'application/pdf' }, body: PDF };
    }
    return json(404, { message: `preview backend: no handler for ${method} ${p}` });
  }
  return { handle, session, tables, calls };
}
