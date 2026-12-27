/** Assignment composer state <-> RPC payload (pure, unit-tested). */
import type { LatePolicy, RubricItem } from '@/lib/grading';
import { newDraftQuestion, validateQuestions, type DraftQuestion } from '@/lib/quiz';

export type AssignmentKind = 'written' | 'file' | 'code' | 'quiz';
export const KIND_LABEL: Record<AssignmentKind, string> = { written: 'Written', file: 'File upload', code: 'Code', quiz: 'Quiz' };
export const KIND_HINT: Record<AssignmentKind, string> = {
  written: 'Students type an answer and can attach files.',
  file: 'Students upload their work (PDF, images, documents).',
  code: 'Students write code in the built-in editor; tests grade it.',
  quiz: 'Multiple choice, multi-select and short answer, auto-graded.',
};

export type CompareMode = 'exact' | 'trim' | 'tokens';
export type TestDraft = { key: string; name: string; stdin: string; expected_stdout: string; is_hidden: boolean; points: string; compare: CompareMode };
export type StarterFile = { key: string; name: string; content: string };

export type AssignmentDraft = {
  kind: AssignmentKind;
  title: string;
  instructions: string;
  points: string;
  due_at: string | null;
  publish_at: string | null;
  allow_late: boolean;
  penalty_per_day: string;
  cutoff_at: string | null;
  allow_resubmit: boolean;
  rubric: RubricItem[];
  allowed_ext: string;
  max_files: string;
  max_mb: string;
  require_text: boolean;
  languages: string[];
  time_limit_ms: string;
  memory_mb: string;
  show_hidden_results: boolean;
  hold_quiz_results: boolean;
  starter_files: StarterFile[];
  tests: TestDraft[];
  questions: DraftQuestion[];
};

const uid = () => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function newTest(n = 1): TestDraft {
  return { key: uid(), name: `Test ${n}`, stdin: '', expected_stdout: '', is_hidden: false, points: '1', compare: 'trim' };
}
export function newStarter(name = 'main'): StarterFile {
  return { key: uid(), name, content: '' };
}
export function newRubricItem(): RubricItem {
  return { id: uid(), label: '', points: 5 };
}

export function emptyDraft(kind: AssignmentKind = 'written'): AssignmentDraft {
  return {
    kind,
    title: '',
    instructions: '',
    points: '100',
    due_at: null,
    publish_at: null,
    allow_late: false,
    penalty_per_day: '10',
    cutoff_at: null,
    allow_resubmit: true,
    rubric: [],
    allowed_ext: '',
    max_files: kind === 'file' ? '5' : '3',
    max_mb: '25',
    require_text: false,
    languages: [],
    time_limit_ms: '2000',
    memory_mb: '256',
    show_hidden_results: false,
    hold_quiz_results: false,
    starter_files: [],
    tests: kind === 'code' ? [newTest(1)] : [],
    questions: kind === 'quiz' ? [newDraftQuestion('mcq')] : [],
  };
}

type Loose = Record<string, unknown>;
const str = (v: unknown, d = '') => (v == null ? d : String(v));

/** Server row (v_assignments) + tests + questions -> editable draft. */
export function draftFromAssignment(a: { kind: string; title: string; instructions: string | null; points: number; due_at: string | null; publish_at: string | null; late_policy: LatePolicy | null; allow_resubmit: boolean; settings: Loose | null; rubric: RubricItem[] | null; starter_files: Record<string, string> | null }, tests: Omit<TestDraft, 'key'>[] = [], questions: DraftQuestion[] = []): AssignmentDraft {
  const base = emptyDraft((a.kind as AssignmentKind) ?? 'written');
  const s = (a.settings ?? {}) as Loose;
  const lp = a.late_policy;
  return {
    ...base,
    title: a.title,
    instructions: a.instructions ?? '',
    points: str(a.points, '100'),
    due_at: a.due_at,
    publish_at: a.publish_at,
    allow_late: !!lp?.allow_late,
    penalty_per_day: str(lp?.penalty_per_day ?? 10, '10'),
    cutoff_at: lp?.cutoff_at ?? null,
    allow_resubmit: a.allow_resubmit,
    rubric: (a.rubric ?? []).map((r) => ({ ...r })),
    allowed_ext: Array.isArray(s.allowed_ext) ? (s.allowed_ext as string[]).join(', ') : '',
    max_files: s.max_files != null ? str(s.max_files) : base.max_files,
    max_mb: s.max_mb != null ? str(s.max_mb) : base.max_mb,
    require_text: !!s.require_text,
    languages: Array.isArray(s.languages) ? (s.languages as string[]) : [],
    time_limit_ms: s.time_limit_ms != null ? str(s.time_limit_ms) : base.time_limit_ms,
    memory_mb: s.memory_mb != null ? str(s.memory_mb) : base.memory_mb,
    show_hidden_results: !!s.show_hidden_results,
    hold_quiz_results: !!s.hold_quiz_results,
    starter_files: Object.entries(a.starter_files ?? {}).map(([name, content]) => ({ key: uid(), name, content })),
    tests: tests.map((t) => ({ ...t, key: uid() })),
    questions: questions.length ? questions : base.questions,
  };
}

export function parseExtList(s: string): string[] {
  return [...new Set(s.split(/[\s,;]+/).map((x) => x.trim().replace(/^\./, '').toLowerCase()).filter(Boolean))];
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

export type DraftErrors = Partial<Record<'title' | 'points' | 'due_at' | 'publish_at' | 'cutoff_at' | 'penalty' | 'rubric' | 'files' | 'limits' | 'languages' | 'tests' | 'starter' | 'questions', string>>;

/** `publish` is stricter: needs a due date in the future, and kind-specific content. */
export function validateDraft(d: AssignmentDraft, mode: 'draft' | 'publish', now: number = Date.now()): DraftErrors {
  const e: DraftErrors = {};
  if (!d.title.trim()) e.title = 'Give the assignment a title.';
  const pts = num(d.points);
  if (!(pts > 0) || pts > 10000) e.points = 'Points must be between 0 and 10000.';
  if (d.due_at && d.publish_at && new Date(d.publish_at) >= new Date(d.due_at)) e.publish_at = 'Publish time must be before the deadline.';
  if (d.allow_late) {
    const p = num(d.penalty_per_day);
    if (!(p >= 0 && p <= 100)) e.penalty = 'Penalty is a percentage between 0 and 100.';
    if (d.cutoff_at && d.due_at && new Date(d.cutoff_at) <= new Date(d.due_at)) e.cutoff_at = 'The late cutoff must be after the deadline.';
  }
  if (d.rubric.length) {
    if (d.rubric.some((r) => !r.label.trim() || !(Number(r.points) > 0))) e.rubric = 'Every rubric row needs a label and points above 0.';
    else if (Math.abs(d.rubric.reduce((s, r) => s + Number(r.points), 0) - pts) > 0.001 && pts > 0) e.rubric = 'Rubric points should add up to the assignment points.';
  }
  if (d.kind === 'file' || d.kind === 'written') {
    const mf = num(d.max_files);
    const mb = num(d.max_mb);
    if (!(mf >= (d.kind === 'file' ? 1 : 0) && mf <= 10)) e.files = d.kind === 'file' ? 'Allow between 1 and 10 files.' : 'Allow between 0 and 10 files.';
    else if (!(mb > 0 && mb <= 100)) e.limits = 'Maximum file size must be between 1 and 100 MB.';
  }
  if (d.kind === 'code') {
    if (!(num(d.time_limit_ms) >= 100 && num(d.time_limit_ms) <= 30000)) e.limits = 'Time limit must be between 100 and 30000 ms.';
    else if (!(num(d.memory_mb) >= 16 && num(d.memory_mb) <= 2048)) e.limits = 'Memory limit must be between 16 and 2048 MB.';
    if (d.tests.some((t) => !t.name.trim() || !(num(t.points) >= 0))) e.tests = 'Every test needs a name and non-negative points.';
    const names = d.starter_files.map((f) => f.name.trim());
    if (names.some((n) => !/^[A-Za-z0-9._-][A-Za-z0-9._/-]{0,99}$/.test(n) || n.includes('..'))) e.starter = 'Starter file names may use letters, digits, dot, dash, underscore and slashes.';
    else if (new Set(names).size !== names.length) e.starter = 'Starter file names must be unique.';
  }
  if (d.kind === 'quiz') {
    const qe = validateQuestions(d.questions);
    if (qe.length && (mode === 'publish' || d.questions.some((q) => q.prompt.trim()))) e.questions = qe[0];
  }
  if (mode === 'publish') {
    if (!d.due_at) e.due_at = 'Set a deadline before publishing.';
    else if (new Date(d.due_at).getTime() < now && !d.allow_late) e.due_at = 'The deadline is already in the past.';
    if (d.kind === 'code' && d.tests.length === 0) e.tests = 'Add at least one test case so the code can be graded.';
  }
  return e;
}

export function settingsFromDraft(d: AssignmentDraft): Loose {
  const s: Loose = {};
  if (d.kind === 'file' || d.kind === 'written') {
    const ext = parseExtList(d.allowed_ext);
    if (ext.length) s.allowed_ext = ext;
    s.max_files = Math.round(num(d.max_files));
    s.max_mb = num(d.max_mb);
    if (d.kind === 'written') s.require_text = d.require_text;
  }
  if (d.kind === 'code') {
    if (d.languages.length) s.languages = d.languages;
    s.time_limit_ms = Math.round(num(d.time_limit_ms));
    s.memory_mb = Math.round(num(d.memory_mb));
    s.show_hidden_results = d.show_hidden_results;
  }
  if (d.kind === 'quiz') s.hold_quiz_results = d.hold_quiz_results;
  return s;
}

export function latePolicyFromDraft(d: AssignmentDraft): LatePolicy {
  return d.allow_late ? { allow_late: true, penalty_per_day: num(d.penalty_per_day) || 0, cutoff_at: d.cutoff_at } : { allow_late: false, penalty_per_day: 0, cutoff_at: null };
}

export type PayloadStatus = 'draft' | 'scheduled' | 'published';

/** Body for `create_assignment`; with `forUpdate` returns the patch for `update_assignment` (no kind/status). */
export function draftToPayload(d: AssignmentDraft, status: PayloadStatus, attachmentIds: string[] = [], forUpdate = false): Loose {
  const body: Loose = {
    title: d.title.trim(),
    instructions: d.instructions,
    points: num(d.points),
    due_at: d.due_at,
    publish_at: d.publish_at,
    late_policy: latePolicyFromDraft(d),
    allow_resubmit: d.allow_resubmit,
    settings: settingsFromDraft(d),
    rubric: d.rubric.map((r) => ({ id: r.id, label: r.label.trim(), points: Number(r.points) })),
    starter_files: d.kind === 'code' ? Object.fromEntries(d.starter_files.filter((f) => f.name.trim()).map((f) => [f.name.trim(), f.content])) : {},
  };
  if (attachmentIds.length) body.attachment_ids = attachmentIds;
  if (!forUpdate) {
    body.kind = d.kind;
    body.status = status;
  }
  return body;
}

export function testsPayload(tests: TestDraft[]) {
  return tests.map((t) => ({ name: t.name.trim(), stdin: t.stdin, expected_stdout: t.expected_stdout, is_hidden: t.is_hidden, points: num(t.points) || 0, compare: t.compare }));
}

/** Which status to create with, given the chosen publish time. */
export function statusForPublish(d: AssignmentDraft, now: number = Date.now()): PayloadStatus {
  return d.publish_at && new Date(d.publish_at).getTime() > now ? 'scheduled' : 'published';
}
