import type {
  AssignmentKind, AssignmentSettings, AssignmentStatus, Attachment, CoursesRow, LanguagesRow, LatePolicy, MyStatus, PostsRow, QuizKind, RubricItem, VisibleTest,
} from '../../../apps/mobile/src/types/db';
import { BST_STARTER, CALC_STARTER, LL_STARTER, PROJECTILE_STARTER } from './code-samples';
import { PROF, PROF_2, PROF_3, PROF_4 } from './people';
import { D, H, NS, ago, at, uid } from './util';

// ---------------------------------------------------------------- courses
export type CourseDef = { idx: number; id: string; code: string; title: string; term: string; color: string; description: string; owner: typeof PROF; joinCode: string; students: number; mode: 'roster' | 'code'; archived?: boolean };

export const COURSES: CourseDef[] = [
  { idx: 1, id: uid(NS.course, 1), code: 'CS201', title: 'Data Structures', term: 'Autumn 2026', color: '#3f3d8f', owner: PROF, joinCode: 'DS26QK', students: 14, mode: 'roster',
    description: 'Arrays, linked structures, trees, hashing and graphs, with weekly Python labs and two quizzes. Complexity analysis throughout.' },
  { idx: 2, id: uid(NS.course, 2), code: 'MA101', title: 'Calculus I', term: 'Autumn 2026', color: '#be1e4d', owner: PROF_2, joinCode: 'CAL1ZR', students: 12, mode: 'roster',
    description: 'Limits, continuity, differentiation and an introduction to integration. Weekly problem sets, handwritten solutions accepted as scans.' },
  { idx: 3, id: uid(NS.course, 3), code: 'HIS110', title: 'Modern Indian History', term: 'Autumn 2026', color: '#b45309', owner: PROF_3, joinCode: 'HIS9WE', students: 10, mode: 'code',
    description: 'From the 1857 uprising to the framing of the Constitution. Reflection essays, an archive visit report and short quizzes.' },
  { idx: 4, id: uid(NS.course, 4), code: 'PH105', title: 'Physics for Engineers', term: 'Autumn 2026', color: '#0f766e', owner: PROF_4, joinCode: 'PHY5LM', students: 9, mode: 'code',
    description: 'Mechanics, waves and optics with a lab component. Lab reports are uploaded as PDFs; one simulation task is in Python.' },
];
export const COURSE = (n: number): CourseDef => COURSES[n - 1]!;

export function courseRows(role: 'student' | 'prof' | 'admin'): CoursesRow[] {
  return COURSES.map((c) => ({
    id: c.id, code: c.code, title: c.title, term: c.term, description: c.description, color: c.color,
    owner_id: role === 'student' ? c.owner.id : PROF.id, owner_name: role === 'student' ? c.owner.name : PROF.name,
    my_role: role === 'student' ? 'student' : 'professor',
    join_code: role === 'student' ? null : c.joinCode, student_count: c.students, open_assignments: 0, regrade_window_days: 7,
    archived: !!c.archived, enrollment_mode: c.mode,
  }));
}

// ---------------------------------------------------------------- languages
export const LANGUAGES: LanguagesRow[] = [
  { id: 'python', label: 'Python', version: '3.12', ext: 'py', editor_mode: 'python' },
  { id: 'javascript', label: 'JavaScript', version: 'Node 22', ext: 'js', editor_mode: 'javascript' },
  { id: 'java', label: 'Java', version: '21', ext: 'java', editor_mode: 'java' },
  { id: 'cpp', label: 'C++', version: 'g++ 13 (C++17)', ext: 'cpp', editor_mode: 'cpp' },
  { id: 'c', label: 'C', version: 'gcc 13 (C17)', ext: 'c', editor_mode: 'c' },
];

// ---------------------------------------------------------------- attachments
export const att = (n: number, name: string, mime: string, size: number, bucket: 'turnin-submissions' | 'turnin-materials' = 'turnin-materials'): Attachment => ({
  id: uid(NS.attachment, n), name, mime, size, bucket, path: `${bucket === 'turnin-materials' ? 'course' : 'sub'}/${n}/${name}`,
});
export const PDF = 'application/pdf';

// ---------------------------------------------------------------- assignments
export type QuizDef = { kind: QuizKind; prompt: string; options: string[]; points: number; answer: number | number[] | string; explanation: string };
export type TestDef = { name: string; stdin: string; out: string; hidden: boolean; points: number };
/** What the signed-in student (Aarav) has done on an assignment. */
export type MineDef = {
  status: MyStatus; score?: number; autoScore?: number; feedback?: string; text?: string; code?: 'draft' | 'final'; quiz?: Record<number, unknown>;
  files?: Attachment[]; lateDays?: number; penalty?: number; returnedNote?: string; submittedAgo?: number; version?: number; heldQuiz?: boolean;
};

export type AssignmentDef = {
  idx: number; course: number; kind: AssignmentKind; title: string; instructions: string; points: number; due: number | null; status: AssignmentStatus;
  publishAt?: number; late: LatePolicy; resubmit: boolean; settings: AssignmentSettings; rubric: RubricItem[]; starter: Record<string, string>;
  attachments: Attachment[]; tests: TestDef[]; quiz: QuizDef[]; mine: MineDef | null;
};

const strictLate: LatePolicy = { allow_late: false, penalty_per_day: 0, cutoff_at: null };
const lateOk = (pct: number, cutoffDays?: number, due?: number): LatePolicy => ({ allow_late: true, penalty_per_day: pct, cutoff_at: cutoffDays != null && due != null ? at(due + cutoffDays * D) : null });
const pyOnly: AssignmentSettings = { languages: ['python'], time_limit_ms: 2000, memory_mb: 256, paste_policy: 'block', show_hidden_results: false };
const R = (id: string, label: string, points: number): RubricItem => ({ id, label, points });

export const ASSIGNMENTS: AssignmentDef[] = [
  {
    idx: 1, course: 1, kind: 'code', title: 'Lab 4: Linked List Reversal', points: 40, due: 2 * D + 3 * H, status: 'published', late: lateOk(10, 2, 2 * D + 3 * H), resubmit: true,
    instructions: `## Reverse a singly linked list

Implement \`reverse(head)\` in **main.py** so it reverses the list **in place** and returns the new head.

### Input format
- Line 1: \`n\`, the number of nodes (0 <= n <= 10^5)
- Line 2: \`n\` space-separated integers

### Output
The values of the reversed list on one line, separated by spaces (an empty line when n = 0).

### Rules
- Use O(1) extra space; recursion is allowed only if you can justify the stack depth in a comment.
- Do not convert the list to a Python \`list\` and back.
- Pasting from outside the editor is disabled for this lab; every keystroke is logged for the integrity review.

*Tip:* draw the pointers for a three node list before you write code.`,
    settings: { ...pyOnly, hold_quiz_results: false }, rubric: [R('r1', 'Correct on all tests', 30), R('r2', 'Code clarity and comments', 6), R('r3', 'Complexity justification', 4)],
    starter: { 'main.py': LL_STARTER }, attachments: [att(1, 'lab4-pointer-diagrams.pdf', PDF, 482_113)],
    tests: [
      { name: 'Three nodes', stdin: '3\n1 2 3\n', out: '3 2 1', hidden: false, points: 5 },
      { name: 'Single node', stdin: '1\n42\n', out: '42', hidden: false, points: 5 },
      { name: 'Empty list', stdin: '0\n\n', out: '', hidden: false, points: 5 },
      { name: 'Duplicates', stdin: '5\n7 7 1 7 7\n', out: '7 7 1 7 7', hidden: true, points: 5 },
      { name: 'Large input (10^5 nodes)', stdin: `5\n10 20 30 40 50\n`, out: '50 40 30 20 10', hidden: true, points: 10 },
      { name: 'Negative values', stdin: '4\n-1 -2 -3 -4\n', out: '-4 -3 -2 -1', hidden: true, points: 5 },
      { name: 'Two nodes', stdin: '2\n9 8\n', out: '8 9', hidden: true, points: 5 },
    ],
    quiz: [], mine: { status: 'draft', code: 'draft' },
  },
  {
    idx: 2, course: 1, kind: 'code', title: 'Lab 3: Stack-based Calculator', points: 40, due: -6 * D, status: 'closed', late: strictLate, resubmit: false,
    instructions: `Evaluate a **postfix (RPN)** expression using an explicit stack.

- Operators: \`+ - * /\` (integer division, truncating toward negative infinity)
- Operands are integers; input is a single line of space-separated tokens.
- Print the result.`,
    settings: { ...pyOnly, show_hidden_results: true }, rubric: [R('r1', 'Test cases', 32), R('r2', 'Style and structure', 8)], starter: { 'main.py': CALC_STARTER }, attachments: [],
    tests: [
      { name: 'Simple addition', stdin: '3 4 +', out: '7', hidden: false, points: 8 },
      { name: 'Mixed operators', stdin: '5 1 2 + 4 * + 3 -', out: '14', hidden: false, points: 8 },
      { name: 'Division', stdin: '20 6 /', out: '3', hidden: true, points: 8 },
      { name: 'Deep stack', stdin: '1 2 3 4 5 + + + +', out: '15', hidden: true, points: 8 },
    ],
    quiz: [], mine: { status: 'graded', score: 36, autoScore: 32, feedback: 'Clean use of the operator table. Division by a negative divisor was not covered by your tests; add one before the next lab. Nice, readable naming.', code: 'final', submittedAgo: 6 * D + 5 * H, version: 2 },
  },
  {
    idx: 3, course: 1, kind: 'quiz', title: 'Quiz 2: Trees and Traversals', points: 20, due: -2 * D, status: 'published', late: strictLate, resubmit: false,
    instructions: 'Closed-book, 20 minutes. Results are released after the deadline once every attempt is in. One attempt only.',
    settings: { hold_quiz_results: true }, rubric: [], starter: {}, attachments: [], tests: [],
    quiz: [
      { kind: 'mcq', prompt: 'What is the in-order traversal of a binary search tree?', options: ['Keys in descending order', 'Keys in ascending order', 'Level by level', 'Root first, then subtrees'], points: 4, answer: 1, explanation: 'In-order visits left subtree, node, right subtree, which yields sorted keys for a BST.' },
      { kind: 'multi', prompt: 'Which of these are valid heap properties for a min-heap? Select all that apply.', options: ['Parent <= children', 'Complete binary tree shape', 'Left child < right child', 'Root holds the minimum'], points: 6, answer: [0, 1, 3], explanation: 'A min-heap is a complete tree where each parent is <= its children; siblings are not ordered.' },
      { kind: 'short', prompt: 'What is the worst-case height of an AVL tree with n nodes, in big-O notation?', options: [], points: 4, answer: 'O(log n)', explanation: 'AVL trees stay balanced, so height is O(log n).' },
      { kind: 'mcq', prompt: 'Deleting a node with two children from a BST is usually done by replacing it with:', options: ['Its parent', 'Its in-order successor', 'A new leaf', 'The tree minimum always'], points: 3, answer: 1, explanation: 'The in-order successor (or predecessor) keeps the BST ordering intact.' },
      { kind: 'short', prompt: 'Name one traversal that uses a queue.', options: [], points: 3, answer: 'level order', explanation: 'Level-order (breadth-first) traversal uses a queue.' },
    ],
    mine: { status: 'submitted', quiz: { 0: 1, 1: [0, 3], 2: 'O(log n)', 3: 1, 4: 'level order' }, heldQuiz: true, submittedAgo: 2 * D + 3 * H },
  },
  {
    idx: 4, course: 1, kind: 'written', title: 'Essay: Amortized Analysis in Practice', points: 25, due: -1 * D - 2 * H, status: 'published', late: lateOk(10, 3, -1 * D - 2 * H), resubmit: true,
    instructions: `Write **400 to 600 words** on amortized analysis.

1. Define amortized cost and contrast it with average-case cost.
2. Analyse one real data structure (dynamic array, hash table resize, or splay tree) with the **aggregate** or **accounting** method.
3. Comment on one practical consequence, such as latency spikes in real-time code.

Cite any reference you use at the end. Late submissions lose 10% per day.`,
    settings: { require_text: true, paste_policy: 'block' }, rubric: [R('r1', 'Definition and contrast', 7), R('r2', 'Worked analysis', 10), R('r3', 'Practical discussion', 5), R('r4', 'Writing quality', 3)], starter: {}, attachments: [], tests: [], quiz: [],
    mine: { status: 'missing' },
  },
  {
    idx: 5, course: 1, kind: 'file', title: 'Project Proposal: Autocomplete Engine', points: 30, due: 9 * D, status: 'published', late: strictLate, resubmit: true,
    instructions: `Submit a **2 page PDF** proposing your semester project.

Include: problem statement, the data structures you intend to use (trie, hash map, heap), expected complexity, and a week-by-week plan.

Teams of up to three: list every member on the first page and submit once per member.`,
    settings: { allowed_ext: ['pdf', 'docx'], max_files: 2, max_mb: 10 }, rubric: [R('r1', 'Clarity of scope', 10), R('r2', 'Data structure choices', 12), R('r3', 'Plan and milestones', 8)], starter: {},
    attachments: [att(2, 'proposal-template.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 38_221)], tests: [], quiz: [],
    mine: { status: 'submitted', files: [att(11, 'autocomplete-proposal.pdf', PDF, 904_552, 'turnin-submissions')], submittedAgo: 20 * H, version: 1 },
  },
  {
    idx: 6, course: 2, kind: 'written', title: 'Problem Set 5: Limits and Continuity', points: 20, due: -9 * D, status: 'closed', late: strictLate, resubmit: false,
    instructions: `Solve problems **1 to 6** from the handout. Show every step; a bare answer earns no marks.

- Q1-Q3: evaluate the limits (use algebraic manipulation or the squeeze theorem)
- Q4: find the values of *a* making f continuous at x = 2
- Q5-Q6: classify the discontinuities`,
    settings: { require_text: true }, rubric: [R('r1', 'Limit evaluation (Q1-Q3)', 9), R('r2', 'Continuity parameter (Q4)', 5), R('r3', 'Classification (Q5-Q6)', 6)], starter: {}, attachments: [att(3, 'ps5-handout.pdf', PDF, 215_004)], tests: [], quiz: [],
    mine: {
      status: 'graded', score: 17, feedback: 'Good work on Q1-Q3. In Q4 you set the one-sided limits equal but forgot to check f(2) itself. Q6: the removable discontinuity is at x = -1, not x = 1.',
      text: 'Q1. lim x->3 (x^2 - 9)/(x - 3) = lim (x+3) = 6.\nQ2. By the squeeze theorem, -x^2 <= x^2 sin(1/x) <= x^2 so the limit at 0 is 0.\nQ3. Multiply by the conjugate: (sqrt(x+4)-2)/x = 1/(sqrt(x+4)+2) -> 1/4.\nQ4. Left limit 4a - 1, right limit 7, so a = 2.\nQ5. Jump discontinuity at x = 0.\nQ6. Removable at x = 1, infinite at x = -2.',
      submittedAgo: 9 * D + 4 * H, version: 1,
    },
  },
  {
    idx: 7, course: 2, kind: 'file', title: 'Problem Set 6: Derivative Rules', points: 20, due: -20 * H, status: 'published', late: lateOk(10, 2, -20 * H), resubmit: true,
    instructions: 'Upload a **scan or photo** of your handwritten solutions (PDF, JPG or PNG). Make sure every page is legible and in order. Late work is accepted for 2 days with a 10% daily penalty.',
    settings: { allowed_ext: ['pdf', 'jpg', 'png'], max_files: 8, max_mb: 20 }, rubric: [R('r1', 'Product and quotient rules', 8), R('r2', 'Chain rule', 8), R('r3', 'Presentation', 4)], starter: {}, attachments: [att(4, 'ps6-handout.pdf', PDF, 190_884)], tests: [], quiz: [],
    mine: { status: 'late', files: [att(12, 'ps6-page1.jpg', 'image/jpeg', 1_804_900, 'turnin-submissions'), att(13, 'ps6-page2.jpg', 'image/jpeg', 1_623_410, 'turnin-submissions')], lateDays: 1, penalty: 10, submittedAgo: 2 * H, version: 1 },
  },
  {
    idx: 8, course: 2, kind: 'written', title: 'Proof Writing: Epsilon-Delta', points: 15, due: -12 * D, status: 'closed', late: strictLate, resubmit: true,
    instructions: 'Prove from the definition that lim x->2 of (3x - 1) = 5. Then prove that f(x) = x^2 is continuous at x = 3. State your choice of delta explicitly.',
    settings: { require_text: true }, rubric: [R('r1', 'Correct delta', 6), R('r2', 'Logical structure', 6), R('r3', 'Notation', 3)], starter: {}, attachments: [], tests: [], quiz: [],
    mine: {
      status: 'returned', text: 'Let eps > 0. Choose delta = eps/3. If |x - 2| < delta then |(3x-1) - 5| = 3|x - 2| < eps. Hence the limit is 5.\n\nFor x^2 at 3: |x^2 - 9| = |x-3||x+3|. Take delta = min(1, eps/7)...',
      returnedNote: 'The first proof is perfect. In the second, justify why |x + 3| < 7 when delta <= 1, then resubmit by Friday.', submittedAgo: 12 * D + 2 * H, version: 1,
    },
  },
  {
    idx: 9, course: 2, kind: 'quiz', title: 'Mid-term Practice Quiz', points: 20, due: 3 * D + 6 * H, status: 'published', late: strictLate, resubmit: true,
    instructions: 'Ungraded practice for the mid-term; you may retake it as many times as you like before the deadline.',
    settings: { hold_quiz_results: false }, rubric: [], starter: {}, attachments: [], tests: [],
    quiz: [
      { kind: 'mcq', prompt: 'What is the derivative of sin(x^2)?', options: ['cos(x^2)', '2x cos(x^2)', '2x sin(x^2)', '-2x cos(x^2)'], points: 5, answer: 1, explanation: 'Chain rule: derivative of the outer function times the derivative of the inner function.' },
      { kind: 'multi', prompt: 'Which of these limits equal 1?', options: ['lim x->0 sin(x)/x', 'lim x->0 (1 - cos x)/x', 'lim x->inf (1 + 1/x)^x ... e', 'lim x->0 (e^x - 1)/x'], points: 5, answer: [0, 3], explanation: 'sin(x)/x and (e^x - 1)/x both tend to 1; the other two tend to 0 and e.' },
      { kind: 'short', prompt: 'State the value of the derivative of ln(x) at x = 2.', options: [], points: 5, answer: '1/2', explanation: 'd/dx ln(x) = 1/x.' },
      { kind: 'mcq', prompt: 'A function is continuous at a if:', options: ['The limit exists', 'f(a) is defined', 'The limit exists and equals f(a)', 'f is differentiable at a'], points: 5, answer: 2, explanation: 'Continuity needs both the limit and the value to exist and agree.' },
    ],
    mine: { status: 'missing' },
  },
  {
    idx: 10, course: 3, kind: 'written', title: 'Reflection: The Revolt of 1857', points: 20, due: 5 * D + 8 * H, status: 'published', late: strictLate, resubmit: true,
    instructions: `Write a **500 word reflection** on one cause of the 1857 uprising that textbooks tend to underplay.

You must engage with **at least two** primary sources from the course reader (for example the proclamation of Bahadur Shah Zafar or the cartridge petitions). Quote briefly and cite page numbers.`,
    settings: { require_text: true, paste_policy: 'allow' }, rubric: [R('r1', 'Argument', 8), R('r2', 'Use of sources', 8), R('r3', 'Clarity', 4)], starter: {}, attachments: [att(5, 'course-reader-unit-2.pdf', PDF, 3_204_118)], tests: [], quiz: [],
    mine: { status: 'draft', text: 'Most accounts begin with the greased cartridges, but the grievances of the sepoys ran deeper. The General Service Enlistment Act of 1856 required Bengal Army soldiers to serve overseas, which many high-caste sepoys considered a loss of ritual purity.\n\nThe annexation policy, especially the takeover of Awadh in 1856, struck at the loyalty of the very region that supplied most of the army...' },
  },
  {
    idx: 11, course: 3, kind: 'file', title: 'Archive Visit Report', points: 15, due: -4 * D, status: 'closed', late: strictLate, resubmit: false,
    instructions: 'Visit the city archive and submit a 2 page report with photographs of two documents. Excused absences must be recorded by the professor.',
    settings: { allowed_ext: ['pdf'], max_files: 1, max_mb: 15 }, rubric: [], starter: {}, attachments: [], tests: [], quiz: [], mine: { status: 'excused' },
  },
  {
    idx: 12, course: 3, kind: 'quiz', title: 'Quiz: Mughal Administration', points: 10, due: 1 * D + 2 * H, status: 'published', late: strictLate, resubmit: false,
    instructions: 'Ten minutes, six questions. Answers are checked automatically.',
    settings: { hold_quiz_results: false }, rubric: [], starter: {}, attachments: [], tests: [],
    quiz: [
      { kind: 'mcq', prompt: 'The mansabdari system ranked officials by:', options: ['Caste', 'Number of cavalry troops (zat and sawar)', 'Years of service', 'Land owned'], points: 2, answer: 1, explanation: 'Rank was expressed through zat and sawar numbers.' },
      { kind: 'short', prompt: 'Who introduced the revenue settlement known as Zabt?', options: [], points: 2, answer: 'Todar Mal', explanation: 'Raja Todar Mal under Akbar.' },
      { kind: 'mcq', prompt: 'Which of these was a provincial governor under the Mughals?', options: ['Subahdar', 'Peshwa', 'Zamorin', 'Nizam-ul-Mulk'], points: 2, answer: 0, explanation: 'Subahdar governed a Subah (province).' },
    ],
    mine: { status: 'missing' },
  },
  {
    idx: 13, course: 4, kind: 'file', title: 'Lab Report: Simple Pendulum', points: 25, due: 6 * D + 10 * H, status: 'published', late: lateOk(5, 3, 6 * D + 10 * H), resubmit: true,
    instructions: `Upload your lab report as a PDF (max 6 pages).

Required sections: aim, apparatus, observation table (at least 8 readings of *T* for different lengths), graph of T^2 vs L, calculation of g with error analysis, and conclusion.`,
    settings: { allowed_ext: ['pdf'], max_files: 1, max_mb: 12 }, rubric: [R('r1', 'Observations', 8), R('r2', 'Graph and analysis', 10), R('r3', 'Error analysis', 7)], starter: {}, attachments: [att(6, 'pendulum-lab-sheet.pdf', PDF, 120_552)], tests: [], quiz: [],
    mine: { status: 'missing' },
  },
  {
    idx: 14, course: 4, kind: 'code', title: 'Simulation: Projectile Motion', points: 30, due: -3 * D, status: 'published', late: strictLate, resubmit: false,
    instructions: 'Simulate a projectile with no air resistance. Given initial speed (m/s) and launch angle (degrees), print the **range** and the **apex height** to one decimal place, using a fixed time step of 0.01 s.',
    settings: { ...pyOnly, show_hidden_results: true }, rubric: [R('r1', 'Correct results', 24), R('r2', 'Readability', 6)], starter: { 'main.py': PROJECTILE_STARTER }, attachments: [],
    tests: [
      { name: '45 degrees, 20 m/s', stdin: '20 45', out: 'range=40.8 apex=10.2', hidden: false, points: 8 },
      { name: '30 degrees, 15 m/s', stdin: '15 30', out: 'range=19.9 apex=2.9', hidden: false, points: 8 },
      { name: 'Steep launch', stdin: '10 80', out: 'range=3.5 apex=4.9', hidden: true, points: 8 },
    ],
    quiz: [], mine: { status: 'graded', score: 28, autoScore: 24, feedback: 'Accurate and tidy. Tip: pre-compute sin and cos once (you did) and consider a closed-form check against your numeric range.', code: 'final', submittedAgo: 3 * D + 6 * H, version: 1 },
  },
  {
    idx: 15, course: 1, kind: 'quiz', title: 'Quiz 3: Heaps and Priority Queues', points: 20, due: 14 * D, status: 'draft', late: strictLate, resubmit: false, instructions: 'Draft. Questions still being written.', settings: { hold_quiz_results: true },
    rubric: [], starter: {}, attachments: [], tests: [],
    quiz: [{ kind: 'mcq', prompt: 'Time complexity of building a binary heap from n elements with bottom-up heapify?', options: ['O(n log n)', 'O(n)', 'O(log n)', 'O(n^2)'], points: 5, answer: 1, explanation: 'Bottom-up heapify is O(n) by a geometric sum argument.' }], mine: null,
  },
  {
    idx: 16, course: 2, kind: 'written', title: 'Problem Set 7: Integration Techniques', points: 20, due: 12 * D, status: 'scheduled', publishAt: 2 * D, late: strictLate, resubmit: false,
    instructions: 'Will open in two days. Substitution and integration by parts.', settings: { require_text: true }, rubric: [R('r1', 'Substitution', 10), R('r2', 'By parts', 10)], starter: {}, attachments: [], tests: [], quiz: [], mine: null,
  },
  {
    idx: 17, course: 1, kind: 'code', title: 'Lab 5: Binary Search Trees', points: 40, due: 16 * D, status: 'draft', late: lateOk(10), resubmit: true,
    instructions: 'Implement `insert` and `inorder` for a BST and use them to sort a stream of integers. Draft.', settings: { ...pyOnly }, rubric: [R('r1', 'Correctness', 32), R('r2', 'Style', 8)], starter: { 'main.py': BST_STARTER }, attachments: [],
    tests: [{ name: 'Sorted output', stdin: '5\n3 1 2 5 4\n', out: '1 2 3 4 5', hidden: false, points: 10 }], quiz: [], mine: null,
  },
];
export const ASSIGN = (n: number): AssignmentDef => ASSIGNMENTS.find((a) => a.idx === n)!;
export const aid = (n: number): string => uid(NS.assignment, n);

export const visibleTests = (a: AssignmentDef): VisibleTest[] => a.tests.map((t, i) => ({ id: uid(NS.test, a.idx * 100 + i), name: t.name, stdin: t.stdin, expected_stdout: t.out, points: t.points })).filter((_, i) => !a.tests[i]!.hidden);

// ---------------------------------------------------------------- posts
type PostDef = { n: number; course: number; kind: PostsRow['kind']; title: string; body: string; pinned?: boolean; ago: number; starts?: number; ends?: number; location?: string; link?: string; attachments?: Attachment[]; author?: typeof PROF };
const POSTS: PostDef[] = [
  { n: 1, course: 1, kind: 'announcement', pinned: true, ago: 5 * H, title: 'Lab 4 deadline and office hours', body: 'Lab 4 is due **Friday 11:59 pm**. I will hold extra office hours on **Thursday 4-6 pm in Room C-204** for anyone stuck on pointer manipulation.\n\n- Bring a pen: we will draw the pointer diagrams on the board\n- The hidden tests include an empty list and a 10^5 node list' },
  { n: 2, course: 1, kind: 'note', ago: 2 * D, title: 'Slides: Trees, heaps and traversals', body: 'Slides from Monday plus the code walkthrough for iterative in-order traversal. The AVL rotation animation is on slide 31.', attachments: [att(21, 'trees-and-traversals.pdf', PDF, 2_418_330), att(22, 'inorder-iterative.py', 'text/x-python', 1_204)] },
  { n: 3, course: 1, kind: 'schedule', ago: 3 * D, title: 'Midsem exam', body: 'Closed book. A cheat sheet (one A4, both sides) is allowed. Seating plan will be on the notice board.', starts: 8 * D + 4 * H, ends: 8 * D + 7 * H, location: 'Examination Hall 2' },
  { n: 4, course: 1, kind: 'schedule', ago: 6 * D, title: 'Doubt clearing session', body: 'Open Q&A before the quiz. Join on campus or online.', starts: 1 * D + 6 * H, ends: 1 * D + 7 * H + 30 * 60_000, location: 'Room C-204', link: 'https://meet.sahyadri.example/cs201-doubts' },
  { n: 5, course: 2, kind: 'announcement', pinned: true, ago: 1 * D, title: 'Problem Set 6 reminder', body: 'Scans are fine, but please **crop and straighten** pages. Unreadable submissions will be returned without marks.' },
  { n: 6, course: 2, kind: 'note', ago: 4 * D, title: 'Formula sheet: derivatives and limits', body: 'One page summary for the mid-term. Please report typos.', attachments: [att(23, 'formula-sheet.pdf', PDF, 301_220)], author: PROF_2 },
  { n: 7, course: 2, kind: 'schedule', ago: 5 * D, title: 'Tutorial: epsilon-delta workshop', body: 'Bring your Problem Set 5 solutions.', starts: 2 * D + 2 * H, ends: 2 * D + 3 * H, location: 'Lecture Hall B' },
  { n: 8, course: 3, kind: 'announcement', ago: 8 * H, title: 'Archive visit: slots open', body: 'The city archive is open to our class on **Tuesday and Wednesday, 10 am to 1 pm**. Carry your college ID.', pinned: true },
  { n: 9, course: 3, kind: 'note', ago: 3 * D, title: 'Reader: Unit 2 primary sources', body: 'The proclamation extracts and cartridge petitions for the reflection essay.', attachments: [att(5, 'course-reader-unit-2.pdf', PDF, 3_204_118)], author: PROF_3 },
  { n: 10, course: 4, kind: 'announcement', ago: 20 * H, title: 'Pendulum lab: bring your own stopwatch', body: 'Phones are fine for timing. Remember that you need **at least 8 lengths**. Lab slots are on the board.', author: PROF_4 },
  { n: 11, course: 4, kind: 'schedule', ago: 2 * D, title: 'Optics lab session', body: 'Bring your lab coat and the optics workbook.', starts: 4 * D + 3 * H, ends: 4 * D + 5 * H, location: 'Physics Lab 2' },
];
export const postRows = (): PostsRow[] => POSTS.map((p) => ({
  id: uid(NS.post, p.n), course_id: COURSE(p.course).id, kind: p.kind, title: p.title, body: p.body,
  starts_at: p.starts != null ? at(p.starts) : null, ends_at: p.ends != null ? at(p.ends) : null, location: p.location ?? null, link: p.link ?? null,
  pinned: !!p.pinned, author_id: (p.author ?? COURSE(p.course).owner).id, author_name: (p.author ?? COURSE(p.course).owner).name, created_at: ago(p.ago), attachments: p.attachments ?? [],
}));
export const POST_DEFS = POSTS;
export const _unused = { D, H };
