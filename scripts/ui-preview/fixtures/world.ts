// Assembles every view's rows for a role. Typed against src/types/db.ts, so a new/changed view or column fails `tsc`.
import type {
  AgendaRow, AssignmentsRow, CasesRow, ClassHealthRow, CourseMembersRow, CourseProgressRow, GradeBookRow, MyStatsRow, MySubmissionsRow, QuizKeysRow, QuizQuestionsRow, RosterRow,
  SubmissionsRow, ViewName, Views,
} from '../../../apps/mobile/src/types/db';
import { ASSIGNMENTS, COURSE, COURSES, LANGUAGES, aid, courseRows, postRows, POST_DEFS, visibleTests, type AssignmentDef } from './content';
import { ADMIN, INSTITUTION_ID, INSTITUTION_NAME, PROF, STUDENTS, meFor, type Role } from './people';
import {
  caseRows, doubtRows, groupCommentRows, groupMemberRows, groupPostRows, groupRows, modLogRows, myCaseRows, notificationRows, regradeRows, regradeWindows, replyRows, reportRows,
} from './social';
import { PROF_SUBS, SUBS, flagsFor, integrityFor, matchRows, revisionsFor, runRows, subId, testRows, versionRows, type SubDef } from './subs';
import { D, H, NS, ago, at, uid } from './util';

export type Tables = { [K in ViewName]: Views[K][] } & { v_cases: CasesRow[] };

const live = (a: AssignmentDef) => a.status === 'published' || a.status === 'closed';

function assignmentRows(role: Role): AssignmentsRow[] {
  const staff = role !== 'student';
  return ASSIGNMENTS.filter((a) => staff || live(a)).map((a) => {
    const subs = PROF_SUBS.filter((s) => s.a.idx === a.idx);
    const mine = SUBS.find((s) => s.a.idx === a.idx && s.si === 0);
    return {
      id: aid(a.idx), course_id: COURSE(a.course).id, course_code: COURSE(a.course).code, course_title: COURSE(a.course).title, kind: a.kind, title: a.title, instructions: a.instructions, points: a.points,
      due_at: a.due == null ? null : at(a.due), publish_at: a.publishAt != null ? at(a.publishAt) : a.status === 'draft' ? null : at(a.due == null ? -D : Math.min(-D, a.due - 7 * D)), status: a.status,
      late_policy: a.late, allow_resubmit: a.resubmit, settings: a.settings, rubric: a.rubric, starter_files: a.starter, attachments: a.attachments, visible_tests: visibleTests(a),
      hidden_test_count: a.tests.filter((t) => t.hidden).length, created_at: ago(30 * D),
      my_status: staff ? null : a.mine?.status ?? null, my_score: staff ? null : mine?.published ? mine.score : null,
      student_count: staff ? COURSE(a.course).students : null, submitted_count: staff ? subs.length : null, graded_count: staff ? subs.filter((s) => s.status === 'graded').length : null,
    };
  });
}

const mySubRow = (s: SubDef): MySubmissionsRow => ({
  id: s.id, assignment_id: aid(s.a.idx), course_id: COURSE(s.a.course).id, status: s.status, my_status: s.my, answer_text: s.text, code: s.code, quiz_answers: s.quiz as MySubmissionsRow['quiz_answers'], attachments: s.files,
  version: s.version, submitted_at: s.submittedAt, is_late: s.late, receipt_hash: s.receipt, auto_score: s.auto,
  score: s.published ? s.score : null, feedback: s.published ? s.feedback : null, rubric_scores: (s.published ? s.rubricScores : null) as MySubmissionsRow['rubric_scores'], grade_published_at: s.published,
  returned_note: s.returnedNote, updated_at: s.updatedAt, penalty_pct: s.penalty, late_days: s.lateDays, excused: s.excused, reopened_until: null,
});

function profSubRow(s: SubDef): SubmissionsRow {
  const st = STUDENTS[s.si]!;
  const ig = integrityFor(s);
  const matches = matchRows().filter((m) => m.submission_a === s.id || m.submission_b === s.id);
  return {
    id: s.id, assignment_id: aid(s.a.idx), course_id: COURSE(s.a.course).id, status: s.status, my_status: s.my, answer_text: s.text, code: s.code, quiz_answers: s.quiz as SubmissionsRow['quiz_answers'], attachments: s.files,
    version: s.version, submitted_at: s.submittedAt, is_late: s.late, receipt_hash: s.receipt, auto_score: s.auto, score: s.score, feedback: s.feedback, rubric_scores: s.rubricScores as SubmissionsRow['rubric_scores'],
    grade_published_at: s.published, returned_note: s.returnedNote, updated_at: s.updatedAt, student_id: st.id, student_name: st.name, roll_no: st.roll, unexplained_chars: ig.unexplained_chars, paste_blocked: ig.paste_attempts,
    similarity_max: matches.length ? Math.max(...matches.map((m) => m.score)) : s.a.kind === 'code' ? 0.12 : null, risk: s.risk, flags: flagsFor(s, caseRows().some((c) => c.submission_id === s.id && c.status !== 'resolved')),
  };
}

function quizRows(): { qs: QuizQuestionsRow[]; keys: QuizKeysRow[] } {
  const qs: QuizQuestionsRow[] = []; const keys: QuizKeysRow[] = [];
  for (const a of ASSIGNMENTS) a.quiz.forEach((q, i) => {
    const id = uid(NS.question, a.idx * 100 + i);
    qs.push({ assignment_id: aid(a.idx), id, ord: i + 1, kind: q.kind, prompt: q.prompt, options: q.options, points: q.points });
    keys.push({ question_id: id, answer: q.answer, explanation: q.explanation });
  });
  return { qs, keys };
}

const courseStudents = (c: number) => STUDENTS.slice(0, COURSE(c).students);
const subStatus = (a: AssignmentDef, si: number): { status: GradeBookRow['status']; score: number | null; late: boolean; published: boolean } => {
  const s = SUBS.find((x) => x.a.idx === a.idx && x.si === si);
  if (!s) return { status: 'missing', score: null, late: false, published: false };
  if (s.excused) return { status: 'excused', score: null, late: false, published: false };
  return { status: s.status === 'draft' ? 'draft' : s.my, score: s.score, late: s.late, published: !!s.published };
};

export function buildTables(role: Role, theme: 'light' | 'dark', accent = 'indigo'): Tables {
  const staff = role !== 'student';
  const { qs, keys } = quizRows();
  const assignments = assignmentRows(role);
  const courses = courseRows(role).map((c) => ({ ...c, open_assignments: assignments.filter((a) => a.course_id === c.id && a.status === 'published' && (a.due_at ? Date.parse(a.due_at) > Date.now() : true) && (staff || a.my_status !== 'submitted')).length }));
  const posts = postRows().map((p) => (staff ? { ...p, author_id: PROF.id, author_name: PROF.name } : p));

  const roster: RosterRow[] = COURSES.flatMap((c) => {
    const joined = courseStudents(c.idx).map((s, i): RosterRow => ({ id: uid(NS.roster, c.idx * 100 + i), course_id: c.id, roll_no: s.roll, full_name: s.name, email: s.email, phone: i % 3 === 0 ? `+91 98${(10_000_00 + i * 7_919 + c.idx * 31).toString().slice(0, 8)}` : null, status: 'joined', user_id: s.id, added_at: ago(40 * D), joined_at: ago((30 - i) * D) }));
    const invited = ['Tanvi Joshi', 'Yash Bhatt', 'Zoya Khan'].map((n, i): RosterRow => ({ id: uid(NS.roster, c.idx * 100 + 50 + i), course_id: c.id, roll_no: `21CS09${i + 1}`, full_name: n, email: `${n.split(' ')[0]!.toLowerCase()}@sahyadri.edu`, phone: null, status: 'invited', user_id: null, added_at: ago(12 * D), joined_at: null }));
    return [...joined, ...invited];
  });

  const members: CourseMembersRow[] = COURSES.flatMap((c) => [
    { course_id: c.id, user_id: PROF.id, full_name: PROF.name, roll_no: null, avatar_code: PROF.avatar, role: 'professor' as const, joined_at: ago(60 * D) },
    ...courseStudents(c.idx).map((s, i) => ({ course_id: c.id, user_id: s.id, full_name: s.name, roll_no: s.roll, avatar_code: s.avatar, role: (i === 3 && c.idx === 1 ? 'ta' : 'student') as 'ta' | 'student', joined_at: ago((30 - i) * D) })),
  ]);

  const gradeBook: GradeBookRow[] = ASSIGNMENTS.filter(live).flatMap((a) => courseStudents(a.course).map((s, si): GradeBookRow => {
    const x = subStatus(a, si);
    return { course_id: COURSE(a.course).id, assignment_id: aid(a.idx), student_id: s.id, student_name: s.name, roll_no: s.roll, status: x.status, score: x.score, points: a.points, is_late: x.late, published: x.published };
  }));

  const health: ClassHealthRow[] = COURSES.flatMap((c) => courseStudents(c.idx).map((s, si) => {
    const rows = gradeBook.filter((g) => g.course_id === c.id && g.student_id === s.id);
    const scored = rows.filter((r) => r.score != null);
    const missing = rows.filter((r) => r.status === 'missing' && ASSIGNMENTS.find((a) => aid(a.idx) === r.assignment_id)!.due! < 0).length;
    return { course_id: c.id, student_id: s.id, student_name: s.name, submitted: rows.filter((r) => ['submitted', 'late', 'graded', 'returned'].includes(r.status)).length, missing, late: rows.filter((r) => r.is_late).length, avg_score_pct: scored.length ? Math.round(scored.reduce((t, r) => t + (r.score! / r.points) * 100, 0) / scored.length) : null, last_active_at: ago((si % 5) * D + 2 * H), at_risk: missing >= 2 || si === 9 };
  }));

  const progress: CourseProgressRow[] = COURSES.map((c) => {
    const ass = ASSIGNMENTS.filter((a) => a.course === c.idx && live(a));
    const mine = SUBS.filter((s) => s.si === 0 && s.a.course === c.idx && s.status !== 'draft' && !s.excused);
    const graded = mine.filter((s) => s.status === 'graded');
    return { course_id: c.id, graded_count: graded.length, submitted_count: mine.length, total_assignments: ass.length, avg_score_pct: graded.length ? Math.round(graded.reduce((t, s) => t + (s.score! / s.a.points) * 100, 0) / graded.length) : null, progress: Math.min(1, mine.length / Math.max(1, ass.length)) };
  });

  const agenda: AgendaRow[] = [
    ...ASSIGNMENTS.filter((a) => a.status === 'published' && a.due != null && a.due > -2 * D).map((a): AgendaRow => ({ course_id: COURSE(a.course).id, course_code: COURSE(a.course).code, kind: 'assignment_due', ref_id: aid(a.idx), title: a.title, at: at(a.due!), ends_at: null })),
    ...POST_DEFS.filter((p) => p.kind === 'schedule' && p.starts != null).map((p): AgendaRow => ({ course_id: COURSE(p.course).id, course_code: COURSE(p.course).code, kind: 'schedule', ref_id: uid(NS.post, p.n), title: p.title, at: at(p.starts!), ends_at: p.ends != null ? at(p.ends) : null })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const myStats: MyStatsRow = { streak_current: 6, streak_best: 14, submitted_total: 21, on_time_total: 19, on_time_rate: 0.905, avg_score_pct: 86, due_this_week: 5, open_doubts: 2 };
  const subsView = staff ? PROF_SUBS.map(profSubRow) : [];
  const mine = SUBS.filter((s) => s.si === 0).map(mySubRow);
  const doubts = doubtRows(role);
  const myCases = myCaseRows();

  return {
    v_admin_overview: [{ users: 482, students: 431, professors: 49, courses: 38, submissions: 6214, open_reports: 3 }],
    v_admin_config: [
      { key: 'owner_email', value: ADMIN.email, updated_at: ago(90 * D) }, { key: 'max_upload_mb', value: 25, updated_at: ago(30 * D) }, { key: 'allowed_ext', value: ['pdf', 'docx', 'png', 'jpg', 'py', 'java', 'cpp', 'zip'], updated_at: ago(30 * D) },
      { key: 'code_time_limit_ms', value: 2000, updated_at: ago(12 * D) }, { key: 'regrade_window_days', value: 7, updated_at: ago(60 * D) }, { key: 'similarity_threshold', value: 0.6, updated_at: ago(8 * D) },
      { key: 'maintenance_banner', value: null, updated_at: ago(3 * D) }, { key: 'push_enabled', value: true, updated_at: ago(45 * D) },
    ],
    v_admin_institutions: [
      { id: INSTITUTION_ID, name: INSTITUTION_NAME, domains: ['sahyadri.edu', 'students.sahyadri.edu'], auto_approve_faculty: false, faculty_allowlist: ['meera.rao@sahyadri.edu', 'anil.kulkarni@sahyadri.edu', 'sunita.joshi@sahyadri.edu'], created_at: ago(120 * D) },
      { id: uid(NS.institution, 2), name: 'Deccan College of Arts and Science', domains: ['deccan.ac.in'], auto_approve_faculty: true, faculty_allowlist: [], created_at: ago(50 * D) },
    ],
    v_admin_pending_faculty: [
      { user_id: uid(NS.user, 50), email: 'p.kamath@sahyadri.edu', full_name: 'Dr. Pooja Kamath', institution_name: INSTITUTION_NAME, created_at: ago(1 * D) },
      { user_id: uid(NS.user, 51), email: 'v.rajan@sahyadri.edu', full_name: 'Prof. Vikram Rajan', institution_name: INSTITUTION_NAME, created_at: ago(3 * D) },
      { user_id: uid(NS.user, 52), email: 'lakshmi.s@deccan.ac.in', full_name: 'Dr. Lakshmi Subramanian', institution_name: 'Deccan College of Arts and Science', created_at: ago(5 * H) },
    ],
    v_agenda: agenda,
    v_assignments: assignments,
    v_class_health: staff ? health : [],
    v_code_runs: runRows(!staff),
    v_course_members: members,
    v_course_progress: progress,
    v_courses: courses,
    v_doubt_replies: replyRows(),
    v_doubts: doubts,
    v_grade_book: staff ? gradeBook : [],
    v_group_comments: groupCommentRows(),
    v_group_members: groupMemberRows(),
    v_group_posts: groupPostRows(),
    v_groups: groupRows(role),
    v_integrity_summary: staff ? PROF_SUBS.filter((s) => s.a.kind !== 'quiz' && s.a.kind !== 'file').map(integrityFor) : [],
    v_languages: LANGUAGES,
    v_me: [meFor(role, theme, accent)],
    v_mod_log: modLogRows(),
    v_my_cases: staff ? [] : myCases,
    v_my_stats: [myStats],
    v_my_submissions: staff ? [] : mine,
    v_notifications: notificationRows(role),
    v_posts: posts,
    v_quiz_keys: staff ? keys : [],
    v_quiz_questions: qs,
    v_regrade_windows: staff ? [] : regradeWindows(),
    v_regrades: regradeRows(role),
    v_reports: reportRows(),
    v_revisions: staff ? PROF_SUBS.filter((s) => s.a.kind === 'code' || s.a.kind === 'written').flatMap(revisionsFor) : [],
    v_roster: staff ? roster : [],
    v_similarity_matches: staff ? matchRows() : [],
    v_submission_versions: SUBS.filter((s) => staff || s.si === 0).flatMap(versionRows),
    v_submissions: subsView,
    v_test_cases_prof: staff ? testRows() : [],
    v_cases: staff ? caseRows() : [],
  };
}
export const _ids = { subId, D, H };
