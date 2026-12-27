// Code execution for code assignments.
//   run    free run with the caller's stdin (no grading, not recorded)
//   test   run the VISIBLE tests, recorded as a `test` run
//   submit save draft -> run ALL tests (hidden included) -> record `grade` run -> submit RPC
// The runner (services/runner) is only ever called from here, signed with TURNIN_RUNNER_SECRET.
import { authenticate, env, serviceClient } from '../_shared/auth.ts';
import { json, readJson } from '../_shared/cors.ts';
import { badRequest, conflict, forbidden, fromRpcError, HttpError, notFound } from '../_shared/errors.ts';
import { clientResults, gradeTests, normaliseTests } from '../_shared/grading.ts';
import { acquireSlot, rateLimit } from '../_shared/ratelimit.ts';
import { callRunner, type RunnerResult } from '../_shared/runner.ts';
import { handler, isUuid } from '../_shared/serve.ts';
import { configValue, effectiveCutoff, recordCodeRun } from '../_shared/svc.ts';

const MAX_CODE_BYTES = 256 * 1024; // hard cap, app_config.max_code_bytes may only lower it
const MAX_STDIN_BYTES = 64 * 1024;
const FILE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}(\/[A-Za-z0-9_][A-Za-z0-9._-]{0,63}){0,2}$/;
const GRADE_BUDGET_MS = 110_000; // Edge Functions are killed at 150 s wall clock

type Files = Record<string, string>;

function parseFiles(raw: unknown, maxFiles: number, maxBytes: number): Files {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw badRequest('invalid_input');
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) throw badRequest('files_empty');
  if (entries.length > maxFiles) throw badRequest('too_many_files');
  const out: Files = {};
  let total = 0;
  const seen = new Set<string>();
  for (const [name, content] of entries) {
    if (!FILE_NAME.test(name) || typeof content !== 'string') throw badRequest('invalid_input');
    if (seen.has(name.toLowerCase())) throw badRequest('invalid_input');
    seen.add(name.toLowerCase());
    total += new TextEncoder().encode(content).length;
    out[name] = content;
  }
  if (total > maxBytes) throw new HttpError(413, 'code_too_large');
  return out;
}

const num = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : d;
};

const pickRunner = (r: RunnerResult) => ({
  status: r.status,
  stdout: r.stdout,
  stderr: r.stderr,
  exit_code: r.exit_code,
  time_ms: r.time_ms,
  memory_kb: r.memory_kb,
  compile_output: r.compile_output,
  truncated: r.truncated,
});

Deno.serve(
  handler('turnin-code', async (req) => {
    const { user, db: userDb } = await authenticate(req);
    const body = await readJson(req, 1_200_000);
    if (!body) throw badRequest();
    const action = body.action;
    if (action !== 'run' && action !== 'test' && action !== 'submit') throw badRequest('invalid_action');
    if (!isUuid(body.assignment_id)) throw badRequest();
    if (typeof body.language !== 'string' || !/^[a-z][a-z0-9_]{0,20}$/.test(body.language)) throw badRequest('language_not_allowed');
    const language = body.language;

    // Per-user limits first (cheap), before touching the database.
    if (action === 'run') rateLimit('code-run', user.id, 20, 60_000);
    else if (action === 'test') rateLimit('code-test', user.id, 10, 60_000);
    else rateLimit('code-submit', user.id, 6, 60_000);
    const release = acquireSlot('code', user.id, 2);

    try {
      const db = serviceClient();
      const { data: a } = await db
        .from('assignments')
        .select('id, course_id, kind, status, points, settings, due_at, late_policy')
        .eq('id', body.assignment_id)
        .maybeSingle();
      if (!a || a.kind !== 'code') throw notFound();

      // Authorisation: membership comes from the DB, never from the client.
      const { data: member } = await db.from('course_members').select('role').eq('course_id', a.course_id).eq('user_id', user.id).maybeSingle();
      if (!member) throw forbidden('not_member');
      const staff = member.role === 'professor' || member.role === 'ta';
      if (action === 'submit' && staff) throw forbidden('forbidden');
      if (!staff) {
        if (a.status !== 'published') throw conflict(a.status === 'closed' ? 'assignment_closed' : 'not_open');
        let cutoff: string | null = null;
        try {
          cutoff = await effectiveCutoff(db, a.id, user.id);
        } catch {
          const lp = a.late_policy ?? {};
          cutoff = lp.allow_late ? (lp.cutoff_at ?? null) : a.due_at;
        }
        if (cutoff && cutoff !== 'infinity' && Date.now() > Date.parse(cutoff)) throw conflict('deadline_passed');
      }

      // Language must be allowed by the assignment and enabled platform-wide.
      const settings = (a.settings ?? {}) as Record<string, unknown>;
      const allowed = Array.isArray(settings.languages) ? (settings.languages as unknown[]).map(String) : [];
      if (allowed.length && !allowed.includes(language)) throw badRequest('language_not_allowed');
      const { data: lang } = await db.from('languages').select('id, enabled').eq('id', language).maybeSingle();
      if (!lang || lang.enabled === false) throw badRequest('language_not_allowed');

      const cfgBytes = Number(await configValue<number>(db, 'max_code_bytes', MAX_CODE_BYTES));
      const maxBytes = Math.min(MAX_CODE_BYTES, Number.isFinite(cfgBytes) && cfgBytes > 0 ? cfgBytes : MAX_CODE_BYTES);
      const maxFiles = Math.min(20, Number(await configValue<number>(db, 'max_code_files', 20)) || 20);
      const files = parseFiles(body.files, maxFiles, maxBytes);

      const timeLimit = num(settings.time_limit_ms, 5000, 500, 10_000);
      const memoryMb = num(settings.memory_mb, 256, 32, 1024);
      const runner = { url: env('TURNIN_RUNNER_URL'), secret: env('TURNIN_RUNNER_SECRET') };
      if (!runner.url || !runner.secret) throw new HttpError(503, 'runner_unavailable');
      const exec = (stdin: string) => callRunner(runner, { language, files, stdin, time_limit_ms: timeLimit, memory_mb: memoryMb });
      const code = { language, files };

      // ---------------------------------------------------------------- run
      if (action === 'run') {
        const stdin = body.stdin === undefined ? '' : body.stdin;
        if (typeof stdin !== 'string' || new TextEncoder().encode(stdin).length > MAX_STDIN_BYTES) throw badRequest('stdin_invalid');
        return json({ action, ...pickRunner(await exec(stdin)) });
      }

      // ---------------------------------------------------------------- tests
      const { data: rows, error: tErr } = await db
        .from('test_cases')
        .select('id, name, stdin, expected_stdout, is_hidden, points, compare, ord')
        .eq('assignment_id', a.id)
        .order('ord', { ascending: true });
      if (tErr) throw new HttpError(500, 'internal');
      let tests = normaliseTests(rows ?? []);
      const showHidden = settings.show_hidden_results === true;

      if (action === 'test') {
        tests = tests.filter((t) => !t.is_hidden);
        if (!tests.length) throw badRequest('no_visible_tests');
        const out = await gradeTests(tests, exec, { budgetMs: GRADE_BUDGET_MS });
        let runId: string | null = null;
        if (!staff) {
          runId = await recordCodeRun(db, { student: user.id, assignment: a.id, kind: 'test', code, status: out.status, passed: out.passed, total: out.total, score: out.score, results: out.results });
        }
        return json({ action, run_id: runId, status: out.status, passed: out.passed, total: out.total, score: out.score, max_score: out.max_score, compile_output: out.compile_output, results: clientResults(out.results, { staff: true, showHidden: true }) });
      }

      // ---------------------------------------------------------------- submit
      const { error: dErr } = await userDb.rpc('save_draft', { p_assignment: a.id, p_answer_text: null, p_code: code, p_quiz: null, p_attachment_ids: null });
      if (dErr) throw fromRpcError(dErr);

      // With no test cases at all, still compile/run once so syntax errors are caught and a grade run exists.
      const toRun = tests.length ? tests : [];
      const out = toRun.length
        ? await gradeTests(toRun, exec, { budgetMs: GRADE_BUDGET_MS })
        : { status: (await exec('')).status === 'compile_error' ? ('compile_error' as const) : ('ok' as const), passed: 0, total: 0, score: 0, max_score: 0, results: [], compile_output: '' };

      const runId = await recordCodeRun(db, { student: user.id, assignment: a.id, kind: 'grade', code, status: out.status, passed: out.passed, total: out.total, score: out.score, results: out.results });
      const { data: submission, error: sErr } = await userDb.rpc('submit', { p_assignment: a.id });
      if (sErr) throw fromRpcError(sErr);

      const visible = out.results.filter((r) => !r.is_hidden);
      return json({
        action,
        run_id: runId,
        status: out.status,
        compile_output: out.compile_output,
        // Totals include hidden tests only when the professor allows it.
        passed: showHidden ? out.passed : visible.filter((r) => r.passed).length,
        total: showHidden ? out.total : visible.length,
        hidden_tests: out.results.length - visible.length,
        results: clientResults(out.results, { staff: false, showHidden }),
        submission,
      });
    } finally {
      release();
    }
  }),
);
