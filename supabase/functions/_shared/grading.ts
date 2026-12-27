import { compareOutput, type CompareMode, isCompareMode } from './compare.ts';
import { HttpError } from './errors.ts';
import type { RunnerResult, RunStatus } from './runner.ts';

export interface TestCase {
  id: string;
  name: string;
  stdin: string;
  expected_stdout: string;
  is_hidden: boolean;
  points: number;
  compare: CompareMode;
}

/** Full per-test record. This is what is stored in code_runs.results (the DB view strips hidden tests for students). */
export interface TestResult {
  id: string;
  name: string;
  is_hidden: boolean;
  passed: boolean;
  status: RunStatus;
  points: number;
  earned: number;
  time_ms: number;
  memory_kb: number | null;
  stdin?: string;
  expected_stdout?: string;
  stdout?: string;
  stderr?: string;
}

export interface GradeOutcome {
  status: RunStatus;
  passed: number;
  total: number;
  score: number;
  max_score: number;
  results: TestResult[];
  compile_output: string;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '\n[truncated]' : s);

export function normaliseTests(rows: Array<Record<string, unknown>>): TestCase[] {
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name ?? 'test'),
    stdin: String(r.stdin ?? ''),
    expected_stdout: String(r.expected_stdout ?? ''),
    is_hidden: r.is_hidden === true,
    points: Number.isFinite(Number(r.points)) ? Number(r.points) : 0,
    compare: isCompareMode(r.compare) ? r.compare : 'trim',
  }));
}

const SEVERITY: RunStatus[] = ['compile_error', 'timeout', 'memory', 'runtime_error', 'ok'];

/**
 * Runs the tests sequentially. A compile error is reported once and short-circuits the remaining tests
 * (they fail with `compile_error`, no container is started for them).
 */
export async function gradeTests(
  tests: TestCase[],
  run: (stdin: string) => Promise<RunnerResult>,
  opts: { budgetMs?: number; now?: () => number } = {},
): Promise<GradeOutcome> {
  const now = opts.now ?? Date.now;
  const started = now();
  const results: TestResult[] = [];
  let compileOutput = '';
  let compileFailed = false;

  for (const t of tests) {
    const base = { id: t.id, name: t.name, is_hidden: t.is_hidden, points: t.points };
    if (compileFailed) {
      results.push({ ...base, passed: false, status: 'compile_error', earned: 0, time_ms: 0, memory_kb: null });
      continue;
    }
    if (opts.budgetMs !== undefined && now() - started > opts.budgetMs) throw new HttpError(504, 'grading_too_slow');
    const r = await run(t.stdin);
    if (r.status === 'compile_error') {
      compileFailed = true;
      compileOutput = r.compile_output;
      results.push({ ...base, passed: false, status: 'compile_error', earned: 0, time_ms: r.time_ms, memory_kb: r.memory_kb });
      continue;
    }
    const passed = r.status === 'ok' && compareOutput(r.stdout, t.expected_stdout, t.compare);
    const rec: TestResult = { ...base, passed, status: r.status, earned: passed ? t.points : 0, time_ms: r.time_ms, memory_kb: r.memory_kb };
    if (!t.is_hidden) {
      rec.stdin = clip(t.stdin, 2000);
      rec.expected_stdout = clip(t.expected_stdout, 4000);
      rec.stdout = clip(r.stdout, 4000);
      rec.stderr = clip(r.stderr, 2000);
    }
    results.push(rec);
  }

  const passed = results.filter((r) => r.passed).length;
  const score = results.reduce((s, r) => s + r.earned, 0);
  const max = results.reduce((s, r) => s + r.points, 0);
  const worst = SEVERITY.find((s) => results.some((r) => r.status === s)) ?? 'ok';
  return { status: results.length ? worst : 'ok', passed, total: results.length, score, max_score: max, results, compile_output: clip(compileOutput, 8000) };
}

/**
 * What a caller may see. Staff see everything. Students never see hidden stdin/expected/stdout; the `passed` flag of a
 * hidden test is only revealed when the assignment allows it (`show_hidden_results`).
 */
export function clientResults(results: TestResult[], opts: { staff: boolean; showHidden: boolean }): Array<Record<string, unknown>> {
  if (opts.staff) return results as unknown as Array<Record<string, unknown>>;
  return results.map((r) =>
    r.is_hidden
      ? { id: r.id, is_hidden: true, ...(opts.showHidden ? { passed: r.passed, status: r.status } : {}) }
      : (r as unknown as Record<string, unknown>),
  );
}
