// Submissions for every (assignment, student) pair plus the integrity data derived from them.
import type {
  Attachment, CodePayload, CodeRunResult, CodeRunsRow, IntegritySummaryRow, MatchRanges, MyStatus, RevisionsRow, Risk, SimilarityMatchesRow, SubmissionFlags,
  SubmissionSnapshot, SubmissionStatus, SubmissionVersionsRow, TestCasesProfRow,
} from '../../../apps/mobile/src/types/db';
import { CALC_SOLUTION, ESSAY_TEXT, LL_AARAV_DRAFT, LL_DIYA, LL_KABIR, LL_ROHAN, PROJECTILE_SOLUTION } from './code-samples';
import { ASSIGNMENTS, ASSIGN, COURSE, aid, att, type AssignmentDef } from './content';
import { STUDENTS } from './people';
import { D, H, NOW, NS, ago, at, hash, uid } from './util';

export type SubDef = {
  id: string; a: AssignmentDef; si: number; status: SubmissionStatus; my: MyStatus; text: string; code: CodePayload | null; quiz: Record<string, unknown> | null; files: Attachment[];
  version: number; submittedAt: string | null; late: boolean; lateDays: number; penalty: number; receipt: string | null; auto: number | null; score: number | null;
  feedback: string | null; rubricScores: unknown; published: string | null; returnedNote: string | null; excused: boolean; updatedAt: string; risk: Risk; heldQuiz: boolean;
};

export const subId = (a: number, si: number): string => uid(NS.submission, a * 100 + si);
const hex = (n: number, len = 64) => { let s = ''; let h = n + 1; while (s.length < len) { h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; s += h.toString(16).padStart(8, '0'); } return s.slice(0, len); };

/** Explicit risk overrides; everything else is low. */
const RISK: Record<string, Risk> = { '1:1': 'high', '1:2': 'high', '1:3': 'medium', '1:4': 'medium', '4:5': 'medium', '4:6': 'medium', '2:10': 'high', '2:13': 'high', '14:8': 'low' };
const A1_SUBMITTED = [1, 2, 3, 4, 5, 6, 8, 11, 12];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function codeFor(a: AssignmentDef, si: number): CodePayload | null {
  if (a.kind !== 'code') return null;
  if (a.idx === 1) return { language: 'python', files: { 'main.py': si === 0 ? LL_AARAV_DRAFT : si === 1 ? LL_DIYA : si === 2 ? LL_ROHAN : si === 4 ? LL_KABIR : si === 3 ? LL_KABIR.replace('# recursive version', '# my approach: recurse to the end') : LL_AARAV_DRAFT.replace('prev', `p${si}`) } };
  if (a.idx === 2) return { language: 'python', files: { 'main.py': si === 10 || si === 13 ? CALC_SOLUTION.replace('stack', 'stk') : CALC_SOLUTION } };
  return { language: 'python', files: { 'main.py': PROJECTILE_SOLUTION } };
}

function build(a: AssignmentDef, si: number): SubDef | null {
  const s = STUDENTS[si]!;
  const base = { id: subId(a.idx, si), a, si, files: [] as Attachment[], quiz: null as Record<string, unknown> | null, text: '', code: codeFor(a, si), version: 1, late: false, lateDays: 0, penalty: 0, receipt: null as string | null, auto: null as number | null, score: null as number | null, feedback: null as string | null, rubricScores: null as unknown, published: null as string | null, returnedNote: null as string | null, excused: false, submittedAt: null as string | null, updatedAt: ago(3 * H), risk: RISK[`${a.idx}:${si}`] ?? 'low', heldQuiz: false };
  const rubricFor = (score: number) => {
    if (!a.rubric.length) return null;
    let left = score;
    return a.rubric.map((r, i) => { const p = i === a.rubric.length - 1 ? left : Math.min(r.points, Math.round(left * r.points / Math.max(1, a.points) * 1.05)); left -= p; return { id: r.id, points: Math.max(0, Math.min(r.points, p)) }; });
  };

  if (si === 0) {
    const m = a.mine;
    if (!m || m.status === 'missing') return null;
    const dueMs = a.due ?? 0;
    const sub: SubDef = { ...base, status: 'draft', my: m.status, text: m.text ?? '', files: m.files ?? [], version: m.version ?? 1, code: m.code ? codeFor(a, 0) : null, quiz: m.quiz ? Object.fromEntries(Object.entries(m.quiz).map(([k, v]) => [uid(NS.question, a.idx * 100 + Number(k)), v])) : null, heldQuiz: !!m.heldQuiz };
    if (m.status === 'draft') return sub;
    if (m.status === 'excused') return { ...sub, status: 'draft', excused: true, my: 'excused' };
    const submittedAt = at(-(m.submittedAgo ?? 6 * H));
    const common = { ...sub, submittedAt, receipt: hex(a.idx * 7), late: m.status === 'late', lateDays: m.lateDays ?? 0, penalty: m.penalty ?? 0, updatedAt: submittedAt };
    if (m.status === 'submitted' || m.status === 'late') return { ...common, status: 'submitted', auto: m.autoScore ?? null };
    if (m.status === 'returned') return { ...common, status: 'returned', returnedNote: m.returnedNote ?? null };
    // graded
    const rs = rubricFor(m.score ?? 0);
    return { ...common, status: 'graded', score: m.score ?? null, auto: m.autoScore ?? null, feedback: m.feedback ?? null, rubricScores: rs, published: at(dueMs + 18 * H), updatedAt: at(dueMs + 18 * H) };
  }

  // classmates
  if (a.status === 'draft' || a.status === 'scheduled') return null;
  const r = hash(a.idx, si) % 100;
  const past = (a.due ?? 0) < 0;
  if (a.idx === 1 && !A1_SUBMITTED.includes(si)) return r < 40 ? { ...base, status: 'draft', my: 'draft', updatedAt: ago(5 * H) } : null;
  if (a.kind === 'file' && a.idx === 11) return null;
  if (!past && a.idx !== 1 && r > 55) return r < 70 ? { ...base, status: 'draft', my: 'draft', text: 'Work in progress...', updatedAt: ago(9 * H) } : null;
  if (past && r < 8) return null;
  const dueMs = a.due ?? 0;
  const isLate = past && r >= 8 && r < 20 && a.late.allow_late;
  const submittedMs = isLate ? dueMs + 5 * H + (r % 9) * H : dueMs - ((r % 40) + 2) * H - (past ? 0 : 0);
  const submittedAt = at(past || a.idx === 1 ? Math.min(submittedMs, -((r % 30) + 1) * H) : -((r % 40) + 2) * H);
  const text = a.kind === 'written' ? (a.idx === 4 ? (si === 6 ? ESSAY_TEXT.replace('Amortized analysis lets us charge', 'Amortized analysis allows us to charge').replace('Python lists over-allocate by roughly 12.5%', 'CPython lists over-allocate by about 12.5%') : si === 5 ? ESSAY_TEXT : `${ESSAY_TEXT.split('\n\n')[0]!.replace('Amortized analysis', `In my view, amortized analysis (${s.name.split(' ')[0]}'s take)`)}\n\nA hash table that doubles its bucket array behaves the same way: resizing is rare and the total cost spreads out. Splay trees show a more subtle case, where the potential function tracks the logarithm of subtree sizes.`) : `Q1. The limit is ${(r % 7) + 2}.\nQ2. By the squeeze theorem the limit is 0.\nQ3. Multiply by the conjugate to get 1/4.\nQ4. a = ${(r % 3) + 1}.\nQ5. Jump discontinuity.\nQ6. Removable discontinuity at x = -1.`) : '';
  const files = a.kind === 'file' ? [att(100 + a.idx * 20 + si, `${s.roll.toLowerCase()}-${slug(a.title).slice(0, 24)}.pdf`, 'application/pdf', 400_000 + r * 7_311, 'turnin-submissions')] : [];
  const quiz = a.kind === 'quiz' ? Object.fromEntries(a.quiz.map((q, i) => [uid(NS.question, a.idx * 100 + i), q.kind === 'multi' ? [0, 1] : q.kind === 'short' ? 'not sure' : (r + i) % 4])) : null;
  const common = { ...base, my: (isLate ? 'late' : 'submitted') as MyStatus, text, files, quiz, submittedAt, late: isLate, lateDays: isLate ? 1 : 0, penalty: isLate ? 10 : 0, receipt: hex(a.idx * 31 + si), updatedAt: submittedAt, auto: a.kind === 'code' ? Math.round(a.points * 0.7) : null, status: 'submitted' as SubmissionStatus };
  const graded = a.status === 'closed' || (past && r % 3 === 0) || a.idx === 14;
  if (graded) {
    const score = Math.min(a.points, Math.round(a.points * (0.55 + ((si * 13 + a.idx * 7) % 40) / 100)));
    return { ...common, status: 'graded', my: 'graded', score, rubricScores: rubricFor(score), feedback: score >= a.points * 0.85 ? 'Excellent, thorough work.' : score >= a.points * 0.65 ? 'Good. See the margin comments for two small fixes.' : 'Needs more working shown; come to office hours.', published: at(dueMs + 20 * H), updatedAt: at(dueMs + 20 * H) };
  }
  return common;
}

export const SUBS: SubDef[] = [];
for (const a of ASSIGNMENTS) {
  const c = COURSE(a.course);
  for (let si = 0; si < c.students; si++) {
    const s = build(a, si);
    if (s) SUBS.push(s);
  }
}
export const subOf = (a: number, si: number): SubDef | undefined => SUBS.find((s) => s.a.idx === a && s.si === si);
/** Rows a professor sees: submitted, graded or returned only. */
export const PROF_SUBS: SubDef[] = SUBS.filter((s) => s.status !== 'draft' && !s.excused);

export function flagsFor(s: SubDef, caseOpen: boolean): SubmissionFlags {
  const reasons: string[] = [];
  if (s.risk === 'high') reasons.push('Large unexplained insertions', 'Very high similarity with another submission');
  if (s.risk === 'medium') reasons.push('Moderate similarity with another submission');
  if (s.late) reasons.push(`Submitted ${s.lateDays} day late`);
  return { late: s.late, late_days: s.lateDays, penalty_pct: s.penalty, reasons, excused: s.excused, case_open: caseOpen };
}

// ------------------------------------------------------------------ integrity
export function integrityFor(s: SubDef): IntegritySummaryRow {
  const high = s.risk === 'high'; const med = s.risk === 'medium';
  const len = s.code ? Object.values(s.code.files).join('').length : s.text.length;
  return {
    submission_id: s.id, assignment_id: aid(s.a.idx), student_id: STUDENTS[s.si]!.id,
    typed_chars: high ? Math.round(len * 0.12) : med ? Math.round(len * 0.55) : Math.round(len * 1.3),
    blocked_paste_chars: high ? 1840 : med ? 220 : 0, unexplained_chars: high ? Math.round(len * 0.86) : med ? Math.round(len * 0.2) : 12,
    blur_count: high ? 17 : med ? 6 : 2, blur_seconds: high ? 940 : med ? 180 : 24, revisions: high ? 4 : med ? 9 : 14, active_minutes: high ? 11 : med ? 34 : 62, risk: s.risk,
    reasons: high ? ['86% of the final text appeared in one burst', '17 times the editor lost focus (940 s away)', '6 blocked paste attempts'] : med ? ['20% of the text has no typing history', '6 focus losses'] : [],
    paste_attempts: high ? 6 : med ? 2 : 0, run_count: s.a.kind === 'code' ? (high ? 2 : 9) : 0,
  };
}

// ------------------------------------------------------------------ similarity
const range = (doc: string, part: string): [number, number][] => { const i = doc.indexOf(part); return i < 0 ? [] : [[i, i + part.length]]; };
const codeOf = (s: SubDef) => Object.values(s.code!.files)[0]!;
const READ_LIST = `def read_list():
    n = int(input())
    values = list(map(int, input().split())) if n else []
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head
`;
const BODY = (s: SubDef) => { const t = codeOf(s); const i = t.indexOf('    # walk'); return i < 0 ? '' : t.slice(i, t.indexOf('\n\ndef read_list')); };
function mk(n: number, a: number, x: number, y: number, score: number, kind: 'code' | 'text', rA: [number, number][], rB: [number, number][], status: 'open' | 'dismissed' | 'confirmed', note: string | null): SimilarityMatchesRow {
  const ranges: MatchRanges = { a: rA, b: rB };
  return { id: uid(NS.match, n), assignment_id: aid(a), submission_a: subId(a, x), submission_b: subId(a, y), name_a: STUDENTS[x]!.name, name_b: STUDENTS[y]!.name, score, kind, ranges, status, note, decided_at: status === 'open' ? null : ago(1 * D) };
}
export function matchRows(): SimilarityMatchesRow[] {
  const d = subOf(1, 1)!; const r = subOf(1, 2)!; const an = subOf(1, 3)!; const k = subOf(1, 4)!;
  const body = (s: SubDef) => { const t = codeOf(s); const b = BODY(s); return range(t, b); };
  const list: SimilarityMatchesRow[] = [
    mk(1, 1, 1, 2, 0.93, 'code', [...range(codeOf(d), READ_LIST), ...body(d)], [...range(codeOf(r), READ_LIST), ...body(r)], 'open', null),
    mk(2, 1, 3, 4, 0.64, 'code', range(codeOf(an), READ_LIST), range(codeOf(k), READ_LIST), 'open', null),
    mk(3, 1, 6, 8, 0.47, 'code', range(codeOf(subOf(1, 6)!), READ_LIST), range(codeOf(subOf(1, 8)!), READ_LIST), 'dismissed', 'Shared starter code only.'),
  ];
  const c1 = subOf(2, 10); const c2 = subOf(2, 13);
  if (c1 && c2) list.push(mk(4, 2, 10, 13, 0.88, 'code', range(codeOf(c1), 'def evaluate'), range(codeOf(c2), 'def evaluate'), 'confirmed', 'Identical structure and variable names.'));
  const e1 = subOf(4, 5); const e2 = subOf(4, 6);
  if (e1 && e2) list.push(mk(5, 4, 5, 6, 0.58, 'text', range(e1.text, ESSAY_TEXT.split('\n\n')[1]!), range(e2.text, ESSAY_TEXT.split('\n\n')[1]!), 'open', null));
  return list;
}

// ------------------------------------------------------------------ revisions (for the replay)
export function revisionsFor(s: SubDef): RevisionsRow[] {
  const final = s.code ? Object.values(s.code.files)[0]! : s.text;
  if (!final) return [];
  const key = s.code ? 'files' : 'text';
  const pasted = s.risk === 'high';
  const steps = pasted ? [0.04, 0.07, 0.1, 1] : [0.08, 0.17, 0.28, 0.4, 0.52, 0.63, 0.74, 0.85, 0.94, 1];
  let prevLen = 0;
  return steps.map((f, i) => {
    const len = Math.floor(final.length * f);
    const content = key === 'files' ? { files: { 'main.py': final.slice(0, len) } } : { text: final.slice(0, len) };
    const inserted = len - prevLen; prevLen = len;
    const burst = pasted && i === steps.length - 1;
    return {
      submission_id: s.id, id: uid(NS.revision, s.a.idx * 10_000 + s.si * 100 + i), seq: i + 1, at: at(-(2 * D) + i * (pasted ? 3 : 7) * 60_000), content,
      typed_chars: burst ? 0 : inserted, blocked_paste_chars: burst ? 1840 : 0, unexplained_chars: burst ? inserted : 0, inserted_chars: inserted, assignment_id: aid(s.a.idx), student_id: STUDENTS[s.si]!.id,
    };
  });
}

// ------------------------------------------------------------------ versions + runs
export function versionRows(s: SubDef): SubmissionVersionsRow[] {
  if (!s.submittedAt) return [];
  const snap = (late: boolean, text: string): SubmissionSnapshot => ({ answer_text: text, code: s.code, quiz_answers: s.quiz as Record<string, never> | null, attachments: s.files, is_late: late });
  const rows: SubmissionVersionsRow[] = [{ submission_id: s.id, version: s.version, submitted_at: s.submittedAt, content_hash: hex(s.a.idx + 3), receipt_hash: s.receipt ?? hex(1), snapshot: snap(s.late, s.text) }];
  if (s.version > 1) rows.push({ submission_id: s.id, version: 1, submitted_at: at(Date.parse(s.submittedAt) - NOW - 7 * H), content_hash: hex(s.a.idx + 9), receipt_hash: hex(s.a.idx + 11), snapshot: snap(false, s.text.slice(0, Math.max(0, s.text.length - 40))) });
  return rows.sort((x, y) => y.version - x.version);
}

export function testRows(): TestCasesProfRow[] {
  return ASSIGNMENTS.flatMap((a) => a.tests.map((t, i) => ({ id: uid(NS.test, a.idx * 100 + i), assignment_id: aid(a.idx), ord: i + 1, name: t.name, stdin: t.stdin, expected_stdout: t.out, is_hidden: t.hidden, points: t.points, compare: 'trim' as const })));
}

function testResults(a: AssignmentDef, passedMask: boolean[], forStudent: boolean): CodeRunResult[] {
  return a.tests.map((t, i) => {
    const id = uid(NS.test, a.idx * 100 + i);
    const passed = passedMask[i] ?? true;
    if (t.hidden && forStudent) return { id, is_hidden: true, ...(a.settings.show_hidden_results ? { passed } : {}) };
    return { id, name: t.name, passed, status: 'ok' as const, stdin: t.stdin, expected_stdout: t.out, stdout: passed ? t.out : t.out.split('').reverse().join('') + '\n', stderr: '', time_ms: 18 + i * 7, points: passed ? t.points : 0 };
  });
}
export const testResultsFor = testResults;

export function runRows(forStudent: boolean): CodeRunsRow[] {
  const rows: CodeRunsRow[] = [];
  let n = 0;
  const push = (a: number, si: number, kind: CodeRunsRow['kind'], status: CodeRunsRow['status'], mask: boolean[], agoMs: number, stderr = '') => {
    const ad = ASSIGN(a);
    const results = kind === 'run' ? [] : testResults(ad, mask, forStudent);
    const passed = mask.filter(Boolean).length;
    rows.push({
      id: uid(NS.run, ++n), submission_id: subId(a, si), assignment_id: aid(a), student_id: STUDENTS[si]!.id, kind, language: 'python', status,
      passed: kind === 'run' ? null : passed, total: kind === 'run' ? null : ad.tests.length, score: kind === 'run' ? null : ad.tests.reduce((t, x, i) => t + (mask[i] ? x.points : 0), 0), results, created_at: ago(agoMs),
    });
    void stderr;
  };
  // Aarav on Lab 4: a compile error, a plain run, a partial test run, then a fully passing test run.
  push(1, 0, 'run', 'compile_error', [], 3 * H);
  push(1, 0, 'run', 'ok', [], 150 * 60_000);
  push(1, 0, 'test', 'ok', [true, true, false, true, false, true, true], 100 * 60_000);
  push(1, 0, 'test', 'ok', [true, true, true, true, true, true, true], 40 * 60_000);
  push(2, 0, 'grade', 'ok', [true, true, true, false], 6 * D + 5 * H);
  push(14, 0, 'grade', 'ok', [true, true, true], 3 * D + 6 * H);
  // Classmates (professor view).
  push(1, 1, 'test', 'ok', [true, true, true, true, true, true, true], 2 * D);
  push(1, 2, 'test', 'ok', [true, true, true, true, true, true, true], 2 * D - 40 * 60_000);
  push(1, 4, 'test', 'ok', [true, true, true, false, true, true, true], 1 * D);
  push(1, 3, 'test', 'runtime_error', [true, false, false, false, false, false, false], 1 * D + 2 * H);
  return rows;
}
export const _d = { D, H };
