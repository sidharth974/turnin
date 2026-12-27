/** Pure presentation helpers for code results (labels, summaries). */
import type { RunStatus } from '@/types/db';

import type { TestResultView } from '@/lib/api/codelab';

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  ok: 'Finished',
  compile_error: 'Compile error',
  runtime_error: 'Runtime error',
  timeout: 'Time limit exceeded',
  memory: 'Memory limit exceeded',
  rejected: 'Rejected',
};

export const runStatusTone = (s: RunStatus): 'ok' | 'danger' | 'warn' => (s === 'ok' ? 'ok' : s === 'timeout' || s === 'memory' ? 'warn' : 'danger');

export type TestSummary = { visibleTotal: number; visiblePassed: number; hidden: number; hiddenPassed: number | null; earned: number; possible: number };

/** Totals for a list of per-test results as the student is allowed to see them. */
export function summarizeTests(results: TestResultView[]): TestSummary {
  let visibleTotal = 0;
  let visiblePassed = 0;
  let hidden = 0;
  let hiddenPassed = 0;
  let hiddenKnown = true;
  let earned = 0;
  let possible = 0;
  for (const r of results) {
    if (r.is_hidden) {
      hidden += 1;
      if (typeof r.passed === 'boolean') hiddenPassed += r.passed ? 1 : 0;
      else hiddenKnown = false;
    } else {
      visibleTotal += 1;
      if (r.passed) visiblePassed += 1;
    }
    if (typeof r.points === 'number') possible += r.points;
    if (typeof r.earned === 'number') earned += r.earned;
  }
  return { visibleTotal, visiblePassed, hidden, hiddenPassed: hidden && hiddenKnown ? hiddenPassed : null, earned, possible };
}

export function testLabel(r: TestResultView, index: number): string {
  if (r.is_hidden) return `Hidden test ${index + 1}`;
  return r.name?.trim() || `Test ${index + 1}`;
}

export function resultTone(r: TestResultView): 'pass' | 'fail' | 'hidden' {
  if (r.is_hidden && typeof r.passed !== 'boolean') return 'hidden';
  return r.passed ? 'pass' : 'fail';
}

/** The submission cutoff for a student: late-policy cutoff when late work is allowed, otherwise the due date. */
export function cutoffOf(a: { due_at: string | null; late_policy?: { allow_late?: boolean; cutoff_at?: string | null } | null }): string | null {
  if (a.late_policy?.allow_late) return a.late_policy.cutoff_at ?? null;
  return a.due_at;
}

export function isPastCutoff(iso: string | null, now = Date.now()): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && now > t;
}
