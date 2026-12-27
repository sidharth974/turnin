// Doubts, regrades, integrity cases, notifications and groups.
import type {
  CasesRow, DoubtRepliesRow, DoubtsRow, GroupCommentsRow, GroupMembersRow, GroupPostsRow, GroupsRow, ModLogRow, MyCasesRow, NotificationsRow, RegradesRow, RegradeWindowsRow,
  ReportsRow,
} from '../../../apps/mobile/src/types/db';
import { ASSIGN, COURSE, aid, att } from './content';
import { AARAV, INSTITUTION_ID, PROF, STUDENTS, type Role } from './people';
import { SUBS, subId, subOf } from './subs';
import { D, H, NS, ago, at, uid } from './util';

// ------------------------------------------------------------------ doubts
type DoubtDef = { n: number; course: number; assignment?: number; q?: string | null; by: number | 'anon:2' | 'anon:5'; title: string; body: string; vis: 'private' | 'public'; status: 'open' | 'answered' | 'resolved'; ago: number; replies: RDef[]; sla?: number; attach?: boolean };
type RDef = { by: number | 'prof'; body: string; answer?: boolean; helpful?: number; ago: number; mine?: boolean };

const DOUBTS: DoubtDef[] = [
  { n: 1, course: 1, assignment: 1, by: 0, vis: 'private', status: 'open', ago: 3 * H, sla: 20 * H, title: 'Why does my reverse() return None on an empty list?', body: 'I handle `head is None` at the top but the test "Empty list" still prints `None`. Is the problem in `read_list` or in my loop?\n\n```python\nif head is None:\n    return\n```', replies: [] },
  { n: 2, course: 1, assignment: 1, by: 'anon:2', vis: 'public', status: 'answered', ago: 1 * D + 2 * H, title: 'Can we use recursion for Lab 4?', body: 'The statement says O(1) extra space, but a recursive solution is so short. Is it allowed if the list is at most 10^5 nodes?', replies: [
    { by: 'prof', body: 'Recursion is allowed only if you justify the stack depth in a comment. With 10^5 nodes the default Python recursion limit will fail, so an **iterative** solution is the safe choice.', answer: true, helpful: 9, ago: 20 * H },
    { by: 3, body: 'You can raise the limit with sys.setrecursionlimit but then you are using O(n) stack anyway.', helpful: 3, ago: 22 * H },
  ] },
  { n: 3, course: 1, by: 3, vis: 'public', status: 'resolved', ago: 4 * D, title: 'AVL rotation: left-right case', body: 'In the slide 31 animation, why is the second rotation applied to the *grandchild*? I thought we rotate at the unbalanced node.', replies: [
    { by: 'prof', body: 'Think of it as two steps: first fix the child (left rotation), then the unbalanced node (right rotation). The animation labels the pivot after the first step.', answer: true, helpful: 12, ago: 3 * D },
    { by: 0, body: 'This helped, thanks! Marking as resolved.', helpful: 1, ago: 3 * D - 3 * H, mine: true },
  ] },
  { n: 4, course: 2, assignment: 6, q: 'q4', by: 0, vis: 'public', status: 'answered', ago: 8 * D, title: 'PS5 Q4: do I need to check f(2) itself?', body: 'For continuity at x = 2, I set the one-sided limits equal. Do I also have to show they equal f(2)?', replies: [
    { by: 'prof', body: 'Yes. Continuity needs the limit **and** the value to agree. Check f(2) = 4a - 1 as well.', answer: true, helpful: 5, ago: 7 * D + 20 * H },
  ] },
  { n: 5, course: 2, by: 6, vis: 'public', status: 'open', ago: 2 * D, sla: -4 * H, title: 'Squeeze theorem: which bounds to pick?', body: 'For x^2 sin(1/x) I used -x^2 and x^2, but how do I know a tighter bound is not needed?', replies: [
    { by: 5, body: 'Any bounds that both go to 0 at the point work. You only need the limit of the bounds to match.', helpful: 2, ago: 1 * D + 6 * H },
  ] },
  { n: 6, course: 3, by: 'anon:5', vis: 'public', status: 'open', ago: 6 * H, title: 'Is the archive visit report group work?', body: 'The brief says "2 page report" but does not say whether pairs can submit together.', replies: [] },
  { n: 7, course: 4, assignment: 13, by: 9, vis: 'public', status: 'answered', ago: 1 * D, title: 'Pendulum: how many oscillations to time?', body: 'Should we time 10 or 20 oscillations per reading? Our stopwatch resolution is 0.01 s.', replies: [
    { by: 'prof', body: 'Time **20 oscillations** and divide: it reduces the reaction-time error to about 1%.', answer: true, helpful: 7, ago: 18 * H },
  ] },
  { n: 8, course: 1, assignment: 3, by: 7, vis: 'private', status: 'open', ago: 9 * H, sla: 30 * H, title: 'Quiz 2 question 2: multiple correct options', body: 'Can you confirm that "Left child < right child" is not a heap property?', replies: [] },
];

const authorName = (by: DoubtDef['by'], role: Role): { id: string | null; name: string } => {
  if (typeof by === 'string') return { id: null, name: 'Anonymous' };
  void role;
  return { id: STUDENTS[by]!.id, name: STUDENTS[by]!.name };
};

export function doubtRows(role: Role): DoubtsRow[] {
  return DOUBTS.filter((d) => role !== 'student' || d.vis === 'public' || d.by === 0).map((d) => {
    const a = authorName(d.by, role);
    return {
      id: uid(NS.doubt, d.n), course_id: COURSE(d.course).id, assignment_id: d.assignment ? aid(d.assignment) : null, question_ref: d.q ?? null, title: d.title, body: d.body, visibility: d.vis, status: d.status,
      author_id: a.id, author_name: a.name, is_mine: role === 'student' && d.by === 0, reply_count: d.replies.length, helpful_count: d.replies.reduce((s, r) => s + (r.helpful ?? 0), 0),
      created_at: ago(d.ago), answered_at: d.status === 'open' ? null : ago(d.ago - 4 * H), sla_due_at: d.sla != null ? at(d.sla) : null, attachments: d.n === 1 ? [att(31, 'repro-screenshot.png', 'image/png', 188_220, 'turnin-materials')] : [],
      is_anonymous: typeof d.by === 'string',
    };
  });
}
export function replyRows(): DoubtRepliesRow[] {
  return DOUBTS.flatMap((d) => d.replies.map((r, i) => ({
    id: uid(NS.reply, d.n * 10 + i), doubt_id: uid(NS.doubt, d.n), author_id: r.by === 'prof' ? COURSE(d.course).owner.id : STUDENTS[r.by]!.id,
    author_name: r.by === 'prof' ? COURSE(d.course).owner.name : STUDENTS[r.by]!.name, author_role: r.by === 'prof' ? ('professor' as const) : ('student' as const), body: r.body,
    is_answer: !!r.answer, helpful_count: r.helpful ?? 0, i_marked_helpful: i === 1, created_at: ago(r.ago), attachments: [],
  })));
}
export const doubtId = (n: number): string => uid(NS.doubt, n);

// ------------------------------------------------------------------ regrades
type RgDef = { n: number; a: number; si: number; reason: string; status: RegradesRow['status']; response?: string; oldScore: number; newScore?: number; ago: number };
const RGS: RgDef[] = [
  { n: 1, a: 6, si: 0, reason: 'In Q4 I did check f(2): line 3 of my working shows f(2) = 4a - 1 = 7, so a = 2 satisfies all three conditions. Could you re-read that line?', status: 'open', oldScore: 17, ago: 1 * D },
  { n: 2, a: 6, si: 3, reason: 'Q6 asks for the *type* of discontinuity at x = -1 and I wrote removable; the key marks it infinite.', status: 'accepted', response: 'You are right, the denominator cancels there. Adding 2 marks.', oldScore: 14, newScore: 16, ago: 5 * D },
  { n: 3, a: 2, si: 6, reason: 'The division test failed only because of floor vs truncation; the statement was ambiguous.', status: 'rejected', response: 'The statement says "toward negative infinity"; // implements exactly that. See the clarification posted on day 2.', oldScore: 30, ago: 4 * D },
  { n: 4, a: 14, si: 9, reason: 'My apex is 4.9 for the steep launch which matches the closed form; the hidden test seems to expect 5.0.', status: 'open', oldScore: 24, ago: 6 * H },
];
export function regradeRows(role: Role): RegradesRow[] {
  return RGS.filter((r) => role !== 'student' || r.si === 0).map((r) => ({
    id: uid(NS.regrade, r.n), submission_id: subId(r.a, r.si), assignment_id: aid(r.a), assignment_title: ASSIGN(r.a).title, student_id: STUDENTS[r.si]!.id, student_name: STUDENTS[r.si]!.name,
    reason: r.reason, status: r.status, response: r.response ?? null, old_score: r.oldScore, new_score: r.newScore ?? null, window_ends_at: at(7 * D - r.ago), created_at: ago(r.ago), decided_at: r.status === 'open' ? null : ago(r.ago - 20 * H),
    course_id: COURSE(ASSIGN(r.a).course).id,
  }));
}
export function regradeWindows(): RegradeWindowsRow[] {
  return SUBS.filter((s) => s.si === 0 && s.status === 'graded').map((s) => {
    const open = RGS.some((r) => r.si === 0 && r.a === s.a.idx && r.status === 'open');
    const days = s.a.idx === 6 ? 2 : 5;
    return { submission_id: s.id, assignment_id: aid(s.a.idx), course_id: COURSE(s.a.course).id, window_ends_at: at(days * D), can_request: !open, has_open_request: open };
  });
}

// ------------------------------------------------------------------ cases
export const CASE_AARAV = uid(NS.case, 1);
export const CASE_DIYA = uid(NS.case, 2);
export const CASE_KARAN = uid(NS.case, 3);
export function caseRows(): CasesRow[] {
  return [
    { id: CASE_AARAV, assignment_id: aid(2), assignment_title: ASSIGN(2).title, submission_id: subId(2, 0), student_id: AARAV.id, student_name: AARAV.name, match_id: null, status: 'open', professor_note: 'Your Lab 3 submission has an unusual structure that overlaps with another one. Please explain, in your own words, how you designed the operator table.', student_response: null, outcome: null, resolution_note: null, created_at: ago(1 * D), responded_at: null, resolved_at: null },
    { id: CASE_DIYA, assignment_id: aid(1), assignment_title: ASSIGN(1).title, submission_id: subId(1, 1), student_id: STUDENTS[1]!.id, student_name: STUDENTS[1]!.name, match_id: uid(NS.match, 1), status: 'responded', professor_note: 'Large unexplained insertions plus a 93% similarity match with another student. Please walk me through your approach.', student_response: 'I wrote the loop on paper first and pasted it from my notes file because I was low on time. I did discuss the pointer idea with Rohan but not the code.', outcome: null, resolution_note: null, created_at: ago(2 * D), responded_at: ago(1 * D), resolved_at: null },
    { id: CASE_KARAN, assignment_id: aid(2), assignment_title: ASSIGN(2).title, submission_id: subId(2, 13), student_id: STUDENTS[13]!.id, student_name: STUDENTS[13]!.name, match_id: uid(NS.match, 4), status: 'resolved', professor_note: 'Identical structure and variable names with another submission.', student_response: 'We studied together and I reused his function.', outcome: 'warning', resolution_note: 'Written warning. Next occurrence will be referred to the committee.', created_at: ago(5 * D), responded_at: ago(4 * D), resolved_at: ago(3 * D) },
  ];
}
export function myCaseRows(): MyCasesRow[] {
  return caseRows().filter((c) => c.student_id === AARAV.id).map((c) => ({ id: c.id, assignment_id: c.assignment_id, assignment_title: c.assignment_title, status: c.status, professor_note: c.professor_note ?? '', my_response: c.student_response, created_at: c.created_at, outcome: c.outcome, resolution_note: c.resolution_note }));
}

// ------------------------------------------------------------------ notifications
type N = { kind: string; title: string; body: string; ref: NotificationsRow['ref']; ago: number; read: boolean };
const N = (kind: string, title: string, body: string, ref: NotificationsRow['ref'], agoMs: number, read: boolean): N => ({ kind, title, body, ref, ago: agoMs, read });
export function notificationRows(role: Role): NotificationsRow[] {
  const c1 = COURSE(1).id; const c2 = COURSE(2).id;
  const list: N[] = role === 'student' ? [
    N('deadline_reminder', 'Due tomorrow: Mughal Administration quiz', 'HIS110 quiz closes in 26 hours.', { type: 'assignment', id: aid(12), course_id: COURSE(3).id }, 40 * 60_000, false),
    N('grade_published', 'Grade published: Projectile Motion', 'You scored 28/30 in PH105.', { type: 'submission', id: subId(14, 0), course_id: COURSE(4).id, assignment_id: aid(14) }, 3 * H, false),
    N('doubt_reply', 'Dr. Meera Rao answered your doubt', 'Recursion is allowed only if you justify the stack depth...', { type: 'doubt', id: doubtId(2), course_id: c1 }, 20 * H, false),
    N('case_opened', 'Integrity review opened on Lab 3', 'Please respond with your explanation.', { type: 'case', id: CASE_AARAV, course_id: c1 }, 1 * D, false),
    N('post', 'New announcement in CS201', 'Lab 4 deadline and office hours', { type: 'post', id: uid(NS.post, 1), course_id: c1 }, 5 * H, true),
    N('assignment_published', 'New assignment: Lab 4 Linked List Reversal', 'Due in 2 days.', { type: 'assignment', id: aid(1), course_id: c1 }, 6 * D, true),
    N('regrade_waiting', 'Regrade request received', 'Your request for Problem Set 5 is with the professor.', { type: 'regrade', id: uid(NS.regrade, 1), course_id: c2 }, 1 * D, true),
    N('submission_returned', 'Returned for revision: Proof Writing', 'Please justify |x + 3| < 7 and resubmit.', { type: 'submission', id: subId(8, 0), course_id: c2, assignment_id: aid(8) }, 11 * D, true),
    N('excused', 'You were excused from Archive Visit Report', 'No submission needed.', { type: 'assignment', id: aid(11), course_id: COURSE(3).id }, 4 * D, true),
    N('assignment_due_changed', 'Deadline extended: Problem Set 6', 'New due date is Friday 11:59 pm.', { type: 'assignment', id: aid(7), course_id: c2 }, 3 * D, true),
    N('group_comment', 'Ananya commented on your post', '"The tutorial link worked for me too."', { type: 'group', id: uid(NS.group, 1) }, 2 * D, true),
    N('roster_joined', 'You were added to PH105', 'Physics for Engineers, Autumn 2026.', { type: 'course', id: COURSE(4).id }, 20 * D, true),
  ] : [
    N('submission_received', 'Rohan Iyer submitted Lab 4', '9 of 14 students have submitted.', { type: 'submission', id: subId(1, 2), course_id: c1, assignment_id: aid(1) }, 25 * 60_000, false),
    N('regrade_requested', 'Regrade request: Problem Set 5', 'Aarav Mehta disputes Q4.', { type: 'regrade', id: uid(NS.regrade, 1), course_id: c2 }, 1 * D, false),
    N('doubt_new', 'New doubt in CS201', 'Why does my reverse() return None on an empty list?', { type: 'doubt', id: doubtId(1), course_id: c1 }, 3 * H, false),
    N('doubt_sla', 'Doubt waiting over 24 hours', 'Squeeze theorem: which bounds to pick?', { type: 'doubt', id: doubtId(5), course_id: c2 }, 4 * H, false),
    N('case_response', 'Diya Sharma responded to the integrity case', 'Lab 4: Linked List Reversal', { type: 'case', id: CASE_DIYA, course_id: c1 }, 1 * D, false),
    N('report_filed', 'A post was reported in Coding Club', 'Open the moderation queue to review.', { type: 'group', id: uid(NS.group, 1) }, 2 * D, true),
    N('roster_student_joined', 'Karan Malhotra joined CS201', '14 of 17 roster students have joined.', { type: 'course', id: c1 }, 3 * D, true),
    N('publish_failed', 'Scheduled publish failed', 'Problem Set 7 could not be published: no questions.', { type: 'assignment', id: aid(16), course_id: c2 }, 5 * D, true),
  ];
  return list.map((n, i) => ({ id: uid(NS.notif, i + 1), kind: n.kind, title: n.title, body: n.body, ref: n.ref, read_at: n.read ? ago(n.ago - 30 * 60_000) : null, created_at: ago(n.ago) }));
}

// ------------------------------------------------------------------ groups
type GDef = { n: number; name: string; topic: string | null; description: string; rules: string; vis: 'public' | 'private'; members: number; mine: 'moderator' | 'member' | null; owner: number };
const GROUPS: GDef[] = [
  { n: 1, name: 'Coding Club', topic: 'Programming', description: 'Weekly problem solving, hackathon teams and interview prep for every branch.', rules: '1. Be kind. 2. No solutions to ongoing graded labs. 3. Credit your sources.', vis: 'public', members: 212, mine: 'moderator', owner: 0 },
  { n: 2, name: 'Placement Prep 2026', topic: 'Careers', description: 'Mock interviews, resume reviews and company-wise experience threads.', rules: 'Share only your own experiences. No referral selling.', vis: 'public', members: 348, mine: 'member', owner: 3 },
  { n: 3, name: 'Math Olympiad Circle', topic: 'Mathematics', description: 'A fortnightly problem set for people who like proofs more than formulas.', rules: 'Hints first, full solutions after 48 hours.', vis: 'public', members: 57, mine: null, owner: 5 },
  { n: 4, name: 'History Buffs', topic: 'Humanities', description: 'Reading list swaps, archive trips and heated (polite) debates.', rules: 'Cite your sources.', vis: 'public', members: 89, mine: 'member', owner: 7 },
  { n: 5, name: 'Hostel Block C', topic: 'Campus life', description: 'Mess menu, laundry timings and lost and found for Block C residents.', rules: 'Residents only. Invite required.', vis: 'private', members: 41, mine: null, owner: 9 },
];
export function groupRows(role: Role): GroupsRow[] {
  return GROUPS.map((g) => ({
    id: uid(NS.group, g.n), institution_id: INSTITUTION_ID, name: g.name, topic: g.topic, description: g.description, rules: g.rules, visibility: g.vis, owner_id: g.n === 1 && role !== 'student' ? PROF.id : STUDENTS[g.owner]!.id,
    member_count: g.members, my_role: role === 'student' ? g.mine : g.n === 1 ? 'owner' : g.n <= 2 ? 'member' : null, created_at: ago((40 - g.n * 5) * D),
  }));
}
export function groupMemberRows(): GroupMembersRow[] {
  const rows: GroupMembersRow[] = [];
  for (const g of GROUPS) {
    STUDENTS.slice(0, 9).forEach((s, i) => rows.push({ group_id: uid(NS.group, g.n), user_id: s.id, full_name: s.name, avatar_code: s.avatar, role: i === g.owner ? 'owner' : i === 2 ? 'moderator' : 'member', joined_at: ago((30 - i) * D), is_banned: false, banned_reason: null }));
  }
  rows.push({ group_id: uid(NS.group, 1), user_id: STUDENTS[10]!.id, full_name: STUDENTS[10]!.name, avatar_code: null, role: 'member', joined_at: ago(2 * D), is_banned: true, banned_reason: 'Repeated spam links' });
  return rows;
}
const GP = [
  { n: 1, g: 1, by: 1, title: 'Weekly challenge: detect a cycle in a linked list', body: 'This week: Floyd vs hash set. Post your approach (not the code!) and complexity. Bonus if you can find the cycle start in O(1) space.', likes: 24, comments: 3, ago: 6 * H },
  { n: 2, g: 1, by: 6, title: 'Hackathon team: need a frontend person', body: 'Two backend people (Python, FastAPI) looking for someone comfortable with React or Flutter. The theme is campus mobility.', likes: 9, comments: 2, ago: 1 * D },
  { n: 3, g: 1, by: 4, title: 'Free resources for practising pointer problems', body: 'Collected a list of visualisers that animate linked list operations. Link in the comments.', likes: 31, comments: 1, ago: 3 * D },
  { n: 4, g: 2, by: 3, title: 'TCS NQT experience (December batch)', body: 'Aptitude was easier than expected; the coding round had two medium problems. Time management is everything.', likes: 52, comments: 0, ago: 2 * D },
  { n: 5, g: 4, by: 7, title: 'Reading list: Subaltern studies primer', body: 'Starting from the Ranajit Guha essays. Anyone want to run a reading group on Sundays?', likes: 12, comments: 0, ago: 4 * D },
];
export function groupPostRows(): GroupPostsRow[] {
  const posts: GroupPostsRow[] = GP.map((p) => ({
    id: uid(NS.gpost, p.n), group_id: uid(NS.group, p.g), author_id: STUDENTS[p.by]!.id, author_name: STUDENTS[p.by]!.name, avatar_code: STUDENTS[p.by]!.avatar, title: p.title, body: p.body,
    attachments: p.n === 3 ? [att(41, 'pointer-visualisers.pdf', 'application/pdf', 84_220, 'turnin-materials')] : [], comment_count: p.comments, like_count: p.likes, i_liked: p.n === 1, removed: false, created_at: ago(p.ago),
  }));
  posts.push({ id: uid(NS.gpost, 6), group_id: uid(NS.group, 1), author_id: STUDENTS[10]!.id, author_name: STUDENTS[10]!.name, avatar_code: null, title: '', body: null, attachments: [], comment_count: 0, like_count: 0, i_liked: false, removed: true, created_at: ago(2 * D) });
  return posts;
}
export function groupCommentRows(): GroupCommentsRow[] {
  const c = (n: number, post: number, by: number, body: string, agoMs: number): GroupCommentsRow => ({ id: uid(NS.comment, n), post_id: uid(NS.gpost, post), author_id: STUDENTS[by]!.id, author_name: STUDENTS[by]!.name, avatar_code: STUDENTS[by]!.avatar, body, removed: false, created_at: ago(agoMs), group_id: uid(NS.group, 1) });
  return [
    c(1, 1, 0, 'Floyd for sure. Once the pointers meet, reset one to head and move both one step at a time, they meet at the cycle start.', 5 * H),
    c(2, 1, 8, 'A hash set of node ids is easier to explain but O(n) space.', 4 * H),
    c(3, 1, 5, 'The proof of why reset-to-head works is a nice little modular arithmetic exercise.', 2 * H),
    c(4, 2, 12, 'I can help with React! DM me your idea.', 20 * H),
    c(5, 2, 2, 'We have a Figma mock ready too.', 18 * H),
    c(6, 3, 3, 'The tutorial link worked for me too.', 2 * D),
  ];
}
export function modLogRows(): ModLogRow[] {
  const m = (n: number, who: number, action: ModLogRow['action'], target: string | null, reason: string, agoMs: number): ModLogRow => ({
    id: uid(NS.modlog, n), group_id: uid(NS.group, 1), moderator_name: STUDENTS[who]!.name, action, target_name: target, reason, created_at: ago(agoMs), target_ref: null, target_kind: null, target_user_id: null,
  });
  return [m(1, 0, 'remove', 'Rahul Verma', 'Spam link to a paid course', 2 * D), m(2, 0, 'ban', 'Rahul Verma', 'Repeated spam links', 2 * D - 60_000), m(3, 2, 'warn', 'Karan Malhotra', 'Please keep graded-lab answers out of the club', 4 * D), m(4, 0, 'promote', 'Rohan Iyer', 'Helpful and consistent', 12 * D)];
}
export function reportRows(): ReportsRow[] {
  return [
    { id: uid(NS.report, 1), group_id: uid(NS.group, 1), kind: 'post', ref_id: uid(NS.gpost, 2), reporter_name: 'Neha Kapoor', reason: 'Looks like recruiting for a paid team', status: 'open', created_at: ago(5 * H) },
    { id: uid(NS.report, 2), group_id: uid(NS.group, 1), kind: 'comment', ref_id: uid(NS.comment, 2), reporter_name: 'Saanvi Desai', reason: 'Rude tone towards another member', status: 'open', created_at: ago(1 * D) },
    { id: uid(NS.report, 3), group_id: uid(NS.group, 1), kind: 'post', ref_id: uid(NS.gpost, 6), reporter_name: 'Meera Nair', reason: 'Spam', status: 'actioned', created_at: ago(2 * D) },
  ];
}
export const groupId = (n: number): string => uid(NS.group, n);
export const _s = { subOf, D, H };
