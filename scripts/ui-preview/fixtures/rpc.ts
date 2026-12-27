// RPC and edge-function emulation: plausible, mostly static answers (nothing is persisted between calls).
import type { CodeRunResult, Json, MySubmissionsRow, RpcName, SubmitResult, UploadSlot, WeeklyRecap } from '../../../apps/mobile/src/types/db';
import { ASSIGN } from './content';
import { meFor, type Role } from './people';
import { testResultsFor } from './subs';
import type { Tables } from './world';
import { NS, at, uid } from './util';

export type Ctx = { role: Role; theme: 'light' | 'dark'; accent: string; tables: Tables };
let counter = 1000;
const newId = () => uid(NS.post, ++counter);

export class RpcError extends Error {
  constructor(message: string, public code = 'P0001') { super(message); }
}

type Handler = (args: Record<string, unknown>, ctx: Ctx) => unknown;
const void_ = () => null;

const HANDLERS: Partial<Record<RpcName, Handler>> = {
  claim_roster: () => ({ joined_course_ids: [] }),
  complete_onboarding: (a, c) => ({ ...meFor(c.role, c.theme, c.accent), full_name: String(a.p_full_name ?? 'Preview User') }),
  update_profile: (a, c) => {
    const me = meFor(c.role, c.theme, c.accent);
    return { ...me, ...(a.p_full_name ? { full_name: String(a.p_full_name) } : {}), ...(a.p_accent_theme ? { accent_theme: String(a.p_accent_theme) } : {}), ...(a.p_theme_pref ? { theme_pref: a.p_theme_pref } : {}) };
  },
  weekly_recap: (): WeeklyRecap => ({ week_start: at(-5 * 86_400_000).slice(0, 10), submitted: 4, on_time: 4, graded: 2, avg_score_pct: 87, streak_current: 6, streak_best: 14, due_next_week: 5, doubts_answered: 2 }),
  similar_doubts: (_a, c) => c.tables.v_doubts.slice(0, 2),
  start_editor_session: () => uid(NS.run, 9_000),
  save_draft: (a, c): MySubmissionsRow => {
    const existing = c.tables.v_my_submissions.find((s) => s.assignment_id === a.p_assignment);
    const base: MySubmissionsRow = existing ?? {
      id: newId(), assignment_id: String(a.p_assignment), course_id: c.tables.v_courses[0]!.id, status: 'draft', my_status: 'draft', answer_text: '', code: null, quiz_answers: null, attachments: [], version: 1, submitted_at: null,
      is_late: false, receipt_hash: null, auto_score: null, score: null, feedback: null, rubric_scores: null, grade_published_at: null, returned_note: null, updated_at: at(0), penalty_pct: 0, late_days: 0, excused: false, reopened_until: null,
    };
    return { ...base, answer_text: (a.p_answer_text as string | null) ?? base.answer_text, code: (a.p_code as MySubmissionsRow['code']) ?? base.code, quiz_answers: (a.p_quiz as MySubmissionsRow['quiz_answers']) ?? base.quiz_answers, updated_at: at(0) };
  },
  submit: (): SubmitResult => ({ submission_id: newId(), version: 1, submitted_at: at(0), is_late: false, receipt_hash: 'a3f9c2e17b44d08a5c6e91f2b7d3048e1a9c5f6b02d7e83a4c1b9f60d2e7a851', auto_score: null }),
  create_upload_slot: (a): UploadSlot => ({ attachment_id: newId(), bucket: a.p_scope === 'submission' ? 'turnin-submissions' : 'turnin-materials', path: `preview/${newId()}/${String(a.p_filename ?? 'file.pdf')}` }),
  roster_import: (a) => ({ added: Array.isArray(a.p_rows) ? a.p_rows.length : 0, updated: 0, skipped: 0, errors: [] }),
  publish_grades: () => 9,
  rotate_join_code: () => 'K7MQ4X',
  join_course: (_a, c) => c.tables.v_courses[0]!.id,
  create_course: newId, create_assignment: newId, create_post: newId, create_group: newId, create_group_post: newId, comment_group_post: newId, ask_doubt: newId, reply_doubt: newId, request_regrade: newId,
  report_content: newId, roster_add: newId, open_case: newId, admin_upsert_institution: newId,
};

export function handleRpc(name: string, args: Record<string, unknown>, ctx: Ctx): unknown {
  const h = HANDLERS[name as RpcName];
  return h ? h(args, ctx) : void_();
}

/** Edge functions (`/functions/v1/<name>`). */
export function handleFunction(name: string, body: Record<string, unknown>): unknown {
  if (name === 'turnin-finalize') return { status: 'ready' };
  if (name === 'turnin-similarity') return { submissions: 9, matches: 3, stored: 3 };
  if (name === 'turnin-delete-account') return {};
  if (name === 'turnin-code') {
    const a = ASSIGN(1);
    const action = String(body.action);
    const files = (body.files ?? {}) as Record<string, string>;
    const src = Object.values(files).join('\n');
    const broken = /TODO|pass\s*$/m.test(src) && !/while|reverse\(/.test(src);
    if (action === 'run') return { action, status: 'ok', stdout: `3 2 1\n`, stderr: '', exit_code: 0, time_ms: 41, memory_kb: 9_216, compile_output: '' };
    const mask = a.tests.map((_, i) => !(broken && i % 2 === 0));
    const results = testResultsFor(a, mask, true) as CodeRunResult[];
    const passed = mask.filter(Boolean).length;
    const common = { run_id: uid(NS.run, 8_000), status: 'ok', compile_output: '', passed, total: a.tests.length, results };
    if (action === 'test') return { action, ...common, score: passed * 5, max_score: a.points };
    return { action, ...common, hidden_tests: a.tests.filter((t) => t.hidden).length, submission: handleRpc('submit', {}, { role: 'student', theme: 'light', accent: 'indigo', tables: {} as Tables }) };
  }
  return {};
}
export type { Json };
