// A tiny PostgREST emulator for the subset supabase-js uses in this app:
//   GET/HEAD /rest/v1/<view>?select=&<col>=<op>.<value>&or=(..)&order=&limit=&offset=   (+ Prefer: count, single-object Accept)
//   POST /rest/v1/rpc/<fn>
// Operators: eq neq gt gte lt lte in is like ilike (and `not.` in front of any). Embedded selects are not used by the app.

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'or', 'and', 'columns']);

/** Split on commas that are not inside parentheses or double quotes. */
export function splitTop(s) {
  const out = []; let depth = 0, q = false, cur = '';
  for (const ch of s) {
    if (ch === '"') q = !q;
    if (!q && ch === '(') depth++;
    if (!q && ch === ')') depth--;
    if (!q && depth === 0 && ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

const unquote = (v) => (v.length > 1 && v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v);
const cmp = (a, b) => {
  const na = typeof a === 'number' ? a : NaN; const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && String(b).trim() !== '') return na - nb;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
};
const like = (v, pat, ci) => {
  const re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/%/g, '.*').replace(/_/g, '.') + '$', ci ? 'i' : '');
  return re.test(String(v));
};

function test(rowVal, op, raw) {
  switch (op) {
    case 'eq': return rowVal != null && String(rowVal) === raw;
    case 'neq': return rowVal == null ? true : String(rowVal) !== raw;
    case 'gt': return rowVal != null && cmp(rowVal, raw) > 0;
    case 'gte': return rowVal != null && cmp(rowVal, raw) >= 0;
    case 'lt': return rowVal != null && cmp(rowVal, raw) < 0;
    case 'lte': return rowVal != null && cmp(rowVal, raw) <= 0;
    case 'is': { const r = raw.toLowerCase(); return r === 'null' ? rowVal == null : r === 'true' ? rowVal === true : r === 'false' ? rowVal === false : false; }
    case 'in': { const list = splitTop(raw.replace(/^\(|\)$/g, '')).map(unquote); return rowVal != null && list.includes(String(rowVal)); }
    case 'like': return rowVal != null && like(rowVal, raw, false);
    case 'ilike': return rowVal != null && like(rowVal, raw, true);
    case 'cs': case 'cd': case 'ov': return Array.isArray(rowVal) && rowVal.some((x) => raw.includes(String(x)));
    default: throw new Error(`unsupported operator "${op}"`);
  }
}

/** `eq.5`, `not.in.(a,b)` -> predicate on a row's column value. */
function predicate(spec) {
  let neg = false; let s = spec;
  if (s.startsWith('not.')) { neg = true; s = s.slice(4); }
  const dot = s.indexOf('.');
  const op = s.slice(0, dot); const raw = s.slice(dot + 1);
  return (v) => (neg ? !test(v, op, raw) : test(v, op, raw));
}

function orPredicate(expr) {
  const parts = splitTop(expr.replace(/^\(|\)$/g, '')).map((p) => {
    const m = /^([a-z_0-9]+)\.(.+)$/i.exec(p);
    if (!m) throw new Error(`bad or() term "${p}"`);
    const f = predicate(m[2]);
    return (row) => f(row[m[1]]);
  });
  return (row) => parts.some((f) => f(row));
}

function orderBy(rows, spec) {
  const terms = splitTop(spec).map((t) => { const [col, ...mods] = t.split('.'); return { col, desc: mods.includes('desc'), nullsFirst: mods.includes('nullsfirst') ? true : mods.includes('nullslast') ? false : mods.includes('desc') }; });
  return [...rows].sort((a, b) => {
    for (const t of terms) {
      const x = a[t.col]; const y = b[t.col];
      if (x == null || y == null) { if (x == null && y == null) continue; return (x == null ? -1 : 1) * (t.nullsFirst ? 1 : -1); }
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0;
      if (c) return t.desc ? -c : c;
    }
    return 0;
  });
}

function project(rows, select) {
  if (!select || select === '*') return rows;
  const cols = splitTop(select).map((c) => c.trim()).filter(Boolean);
  if (cols.includes('*') || cols.some((c) => c.includes('('))) return rows;
  return rows.map((r) => Object.fromEntries(cols.map((c) => { const [alias, src] = c.includes(':') ? c.split(':') : [c, c]; return [alias, r[src]]; })));
}

const err = (status, code, message, details = null) => ({ status, body: { code, message, details, hint: null } });

/**
 * @returns {{status:number, body:unknown, headers?:Record<string,string>}}
 */
export function queryView(tables, name, searchParams, { method = 'GET', prefer = '', accept = '' } = {}) {
  const all = tables[name];
  if (!all) return err(404, 'PGRST205', `Could not find the table 'turnin.${name}' in the schema cache`);
  let rows = all;
  try {
    for (const [key, value] of searchParams.entries()) {
      if (key === 'or') { const f = orPredicate(value); rows = rows.filter(f); continue; }
      if (RESERVED.has(key)) continue;
      const f = predicate(value);
      rows = rows.filter((r) => f(r[key]));
    }
    if (searchParams.get('order')) rows = orderBy(rows, searchParams.get('order'));
  } catch (e) {
    return err(400, 'PGRST100', `preview emulator: ${e.message}`);
  }
  const total = rows.length;
  const offset = Number(searchParams.get('offset') ?? 0) || 0;
  const limit = searchParams.has('limit') ? Number(searchParams.get('limit')) : Infinity;
  rows = rows.slice(offset, offset + limit);
  const headers = {};
  if (/count=/.test(prefer)) headers['content-range'] = rows.length ? `${offset}-${offset + rows.length - 1}/${total}` : `*/${total}`;
  const out = project(rows, searchParams.get('select') ?? '*');
  if (method === 'HEAD') return { status: 200, headers, body: null };
  if (/application\/vnd\.pgrst\.object\+json/.test(accept)) {
    if (out.length !== 1) return err(406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned', `The result contains ${out.length} rows`);
    return { status: 200, headers, body: out[0] };
  }
  return { status: 200, headers, body: out };
}
