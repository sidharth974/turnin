// Hand-written to match supabase/migrations/*_turnin_*.sql exactly (schema `turnin`).
// Clients read views with supabase.schema('turnin').from('v_...') and call RPCs with supabase.schema('turnin').rpc(...).
// Timestamps are ISO strings, numeric columns arrive as JSON numbers, uuids as strings.

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

// ---- enums (all are plain text + CHECK constraints in SQL) -------------------------------------
export type UserRole = 'student' | 'professor' | 'admin';
export type ProfileStatus = 'active' | 'pending' | 'rejected' | 'suspended';
export type ThemePref = 'system' | 'light' | 'dark';
export type MemberRole = 'student' | 'ta' | 'professor';
export type EnrollmentMode = 'roster' | 'code';
export type RosterStatus = 'invited' | 'joined' | 'removed';
export type PostKind = 'announcement' | 'note' | 'schedule';
export type AgendaKind = 'assignment_due' | 'schedule';
export type AssignmentKind = 'written' | 'file' | 'code' | 'quiz';
export type AssignmentStatus = 'draft' | 'scheduled' | 'published' | 'closed';
export type SubmissionStatus = 'draft' | 'submitted' | 'graded' | 'returned';
/** Student-facing status; `graded` only once the grade is published. */
export type MyStatus = 'missing' | 'draft' | 'submitted' | 'late' | 'graded' | 'returned' | 'excused';
export type QuizKind = 'mcq' | 'multi' | 'short';
export type CompareMode = 'exact' | 'trim' | 'tokens';
export type RunKind = 'run' | 'test' | 'grade';
export type RunStatus = 'ok' | 'compile_error' | 'runtime_error' | 'timeout' | 'memory' | 'rejected';
export type Risk = 'low' | 'medium' | 'high';
export type MatchKind = 'code' | 'text';
export type MatchStatus = 'open' | 'dismissed' | 'confirmed';
export type CaseStatus = 'open' | 'responded' | 'resolved';
export type CaseOutcome = 'cleared' | 'warning' | 'penalty' | 'referred';
export type DoubtVisibility = 'private' | 'public';
export type DoubtStatus = 'open' | 'answered' | 'resolved';
export type RegradeStatus = 'open' | 'accepted' | 'rejected' | 'withdrawn';
export type RegradeDecision = 'accepted' | 'rejected';
export type GroupVisibility = 'public' | 'private';
export type GroupRole = 'member' | 'moderator' | 'owner';
export type ReportKind = 'post' | 'comment';
export type ReportStatus = 'open' | 'actioned' | 'dismissed';
export type ModAction = 'remove' | 'restore' | 'warn' | 'ban' | 'unban' | 'dismiss' | 'promote' | 'demote';
export type UploadScope = 'submission' | 'assignment' | 'post' | 'doubt' | 'group';
export type StorageBucket = 'turnin-submissions' | 'turnin-materials';
export type PushPlatform = 'ios' | 'android' | 'web';
export type EditorEventType = 'paste_blocked' | 'blur' | 'focus' | 'run' | 'key_burst';
export type NotificationKind =
  | 'post' | 'assignment_published' | 'assignment_due_changed' | 'deadline_reminder' | 'submission_received' | 'grade_published' | 'grade_updated'
  | 'submission_returned' | 'excused' | 'doubt_new' | 'doubt_reply' | 'doubt_followup' | 'doubt_resolved' | 'doubt_sla' | 'regrade_requested'
  | 'regrade_decision' | 'regrade_waiting' | 'case_opened' | 'case_response' | 'case_resolved' | 'faculty_decision' | 'roster_joined'
  | 'roster_student_joined' | 'roster_removed' | 'group_comment' | 'report_filed' | 'moderation' | 'publish_failed';
/** Stable error codes: the message of every RPC error is one of these (or a Postgres error text for unexpected failures). */
export type ErrorCode =
  | 'unauthenticated' | 'forbidden' | 'not_found' | 'not_member' | 'invalid_input' | 'invalid_state' | 'invalid_score' | 'rate_limited'
  | 'profile_required' | 'not_active' | 'already_onboarded' | 'domain_not_allowed' | 'identity_not_verified' | 'domain_taken'
  | 'invalid_email' | 'invalid_phone' | 'contact_required' | 'duplicate_in_batch' | 'conflict' | 'already_on_roster' | 'too_many_rows' | 'not_on_roster' | 'invalid_code'
  | 'course_archived' | 'not_open' | 'assignment_closed' | 'deadline_passed' | 'already_submitted' | 'already_graded' | 'not_submitted' | 'nothing_to_submit' | 'empty_submission'
  | 'resubmit_not_allowed' | 'has_submissions' | 'quiz_needs_questions' | 'immutable_field' | 'submission_immutable' | 'excused'
  | 'grade_run_required' | 'language_not_allowed' | 'code_too_large' | 'text_too_large' | 'too_many_files' | 'attachment_invalid' | 'attachment_not_ready'
  | 'attachments_not_allowed' | 'file_type_not_allowed' | 'file_too_large' | 'too_many_pending' | 'object_missing'
  | 'too_many_revisions' | 'case_already_open' | 'doubt_resolved' | 'regrade_window_closed' | 'regrade_already_open'
  | 'name_taken' | 'invite_only' | 'banned' | 'owner_cannot_leave' | 'content_removed' | 'already_reported' | 'mod_log_immutable';

// ---- jsonb shapes -------------------------------------------------------------------------------
export interface Attachment { id: string; name: string; mime: string; size: number; bucket: StorageBucket; path: string }
export interface LatePolicy { allow_late: boolean; penalty_per_day: number; cutoff_at: string | null }
export interface AssignmentSettings {
  allowed_ext?: string[]; max_files?: number; max_mb?: number; paste_policy?: 'block' | 'allow'; languages?: string[];
  time_limit_ms?: number; memory_mb?: number; show_hidden_results?: boolean; require_text?: boolean; hold_quiz_results?: boolean;
  [key: string]: Json | undefined;
}
export interface RubricItem { id: string; label: string; points: number }
export interface VisibleTest { id: string; name: string; stdin: string; expected_stdout: string; points: number }
export interface CodePayload { language: string; files: Record<string, string> }
/** One entry per test. Hidden tests are reduced to `{id, is_hidden: true}` (plus `passed` when show_hidden_results) for students. */
export interface CodeRunResult {
  id: string; name?: string; passed?: boolean; is_hidden?: boolean; hidden?: boolean; status?: RunStatus;
  stdin?: string; expected_stdout?: string; stdout?: string; stderr?: string; time_ms?: number; points?: number;
  [key: string]: Json | undefined;
}
export interface MatchRanges { a: [number, number][]; b: [number, number][] }
export interface NotificationRef { type?: string; id?: string; course_id?: string; assignment_id?: string; group_id?: string; [key: string]: Json | undefined }
export interface SubmissionFlags { late: boolean; late_days: number; penalty_pct: number; reasons: string[]; excused: boolean; case_open: boolean }
/** Editor revision content: written work uses `text`, code uses `files`. */
export interface RevisionContent { text?: string; files?: Record<string, string> }
export interface SubmissionSnapshot { answer_text: string; code: CodePayload | null; quiz_answers: Record<string, Json> | null; attachments: Attachment[]; is_late: boolean }

// ---- view rows ----------------------------------------------------------------------------------
export interface AdminOverviewRow {
  users: number;
  students: number;
  professors: number;
  courses: number;
  submissions: number;
  open_reports: number;
}

export interface AdminPendingFacultyRow {
  user_id: string;
  email: string | null;
  full_name: string;
  institution_name: string | null;
  created_at: string;
}

export interface AdminInstitutionsRow {
  id: string;
  name: string;
  domains: string[];
  auto_approve_faculty: boolean;
  faculty_allowlist: string[];
  created_at: string;
}

export interface AdminConfigRow {
  key: string;
  value: Json;
  updated_at: string;
}

export interface AgendaRow {
  course_id: string;
  course_code: string;
  kind: AgendaKind;
  ref_id: string;
  title: string;
  at: string;
  ends_at: string | null;
}

export interface AssignmentsRow {
  id: string;
  course_id: string;
  course_code: string;
  course_title: string;
  kind: AssignmentKind;
  title: string;
  instructions: string;
  points: number;
  due_at: string | null;
  publish_at: string | null;
  status: AssignmentStatus;
  late_policy: LatePolicy;
  allow_resubmit: boolean;
  settings: AssignmentSettings;
  rubric: RubricItem[];
  starter_files: Record<string, string>;
  attachments: Attachment[];
  visible_tests: VisibleTest[];
  hidden_test_count: number;
  created_at: string;
  my_status: MyStatus | null;
  my_score: number | null;
  student_count: number | null;
  submitted_count: number | null;
  graded_count: number | null;
}

export interface ClassHealthRow {
  course_id: string;
  student_id: string;
  student_name: string;
  submitted: number;
  missing: number;
  late: number;
  avg_score_pct: number | null;
  last_active_at: string | null;
  at_risk: boolean;
}

export interface CodeRunsRow {
  id: string;
  submission_id: string | null;
  assignment_id: string;
  student_id: string;
  kind: RunKind;
  language: string;
  status: RunStatus;
  passed: number | null;
  total: number | null;
  score: number | null;
  results: CodeRunResult[];
  created_at: string;
}

export interface CourseMembersRow {
  course_id: string;
  user_id: string;
  full_name: string;
  roll_no: string | null;
  avatar_code: string | null;
  role: MemberRole;
  joined_at: string;
}

export interface CourseProgressRow {
  course_id: string;
  graded_count: number;
  submitted_count: number;
  total_assignments: number;
  avg_score_pct: number | null;
  progress: number;
}

export interface CoursesRow {
  id: string;
  code: string;
  title: string;
  term: string | null;
  description: string;
  color: string;
  owner_id: string;
  owner_name: string;
  my_role: MemberRole;
  join_code: string | null;
  student_count: number;
  open_assignments: number;
  regrade_window_days: number;
  archived: boolean;
  enrollment_mode: EnrollmentMode;
}

export interface DoubtRepliesRow {
  id: string;
  doubt_id: string;
  author_id: string | null;
  author_name: string;
  author_role: MemberRole;
  body: string;
  is_answer: boolean;
  helpful_count: number;
  i_marked_helpful: boolean;
  created_at: string;
  attachments: Attachment[];
}

export interface DoubtsRow {
  id: string;
  course_id: string;
  assignment_id: string | null;
  question_ref: string | null;
  title: string;
  body: string;
  visibility: DoubtVisibility;
  status: DoubtStatus;
  author_id: string | null;
  author_name: string;
  is_mine: boolean;
  reply_count: number;
  helpful_count: number;
  created_at: string;
  answered_at: string | null;
  sla_due_at: string | null;
  attachments: Attachment[];
  is_anonymous: boolean;
}

export interface GradeBookRow {
  course_id: string;
  assignment_id: string;
  student_id: string;
  student_name: string;
  roll_no: string | null;
  status: MyStatus;
  score: number | null;
  points: number;
  is_late: boolean;
  published: boolean;
}

export interface GroupCommentsRow {
  id: string;
  post_id: string;
  author_id: string;
  author_name: string;
  avatar_code: string | null;
  body: string | null;
  removed: boolean;
  created_at: string;
  group_id: string;
}

export interface GroupMembersRow {
  group_id: string;
  user_id: string;
  full_name: string;
  avatar_code: string | null;
  role: GroupRole;
  joined_at: string;
  /** true rows exist only for moderators (so they can unban); joined_at is the ban time */
  is_banned: boolean;
  banned_reason: string | null;
}

export interface GroupPostsRow {
  id: string;
  group_id: string;
  author_id: string;
  author_name: string;
  avatar_code: string | null;
  title: string;
  body: string | null;
  attachments: Attachment[];
  comment_count: number;
  like_count: number;
  i_liked: boolean;
  removed: boolean;
  created_at: string;
}

export interface GroupsRow {
  id: string;
  institution_id: string;
  name: string;
  topic: string | null;
  description: string;
  rules: string;
  visibility: GroupVisibility;
  owner_id: string;
  member_count: number;
  my_role: GroupRole | null;
  created_at: string;
}

export interface IntegritySummaryRow {
  submission_id: string;
  assignment_id: string;
  student_id: string;
  typed_chars: number;
  blocked_paste_chars: number;
  unexplained_chars: number;
  blur_count: number;
  blur_seconds: number;
  revisions: number;
  active_minutes: number;
  risk: Risk;
  reasons: string[];
  paste_attempts: number;
  run_count: number;
}

export interface LanguagesRow {
  id: string;
  label: string;
  version: string;
  ext: string;
  editor_mode: string;
}

export interface MeRow {
  id: string;
  email: string | null;
  full_name: string;
  role: UserRole;
  status: ProfileStatus;
  institution_id: string | null;
  institution_name: string | null;
  roll_no: string | null;
  avatar_code: string | null;
  accent_theme: string;
  theme_pref: ThemePref;
  streak_current: number;
  streak_best: number;
  is_admin: boolean;
}

export interface ModLogRow {
  id: string;
  group_id: string;
  moderator_name: string;
  action: ModAction;
  target_name: string | null;
  reason: string;
  created_at: string;
  target_ref: string | null;
  target_kind: string | null;
  target_user_id: string | null;
}

export interface RegradeWindowsRow {
  submission_id: string;
  assignment_id: string;
  course_id: string;
  window_ends_at: string;
  can_request: boolean;
  has_open_request: boolean;
}

export interface MyCasesRow {
  id: string;
  assignment_id: string;
  assignment_title: string;
  status: CaseStatus;
  professor_note: string;
  my_response: string | null;
  created_at: string;
  outcome: CaseOutcome | null;
  resolution_note: string | null;
}

export interface MyStatsRow {
  streak_current: number;
  streak_best: number;
  submitted_total: number;
  on_time_total: number;
  on_time_rate: number;
  avg_score_pct: number | null;
  due_this_week: number;
  open_doubts: number;
}

export interface MySubmissionsRow {
  id: string;
  assignment_id: string;
  course_id: string;
  status: SubmissionStatus;
  my_status: MyStatus;
  answer_text: string;
  code: CodePayload | null;
  quiz_answers: Record<string, Json> | null;
  attachments: Attachment[];
  version: number;
  submitted_at: string | null;
  is_late: boolean;
  receipt_hash: string | null;
  auto_score: number | null;
  score: number | null;
  feedback: string | null;
  rubric_scores: Json | null;
  grade_published_at: string | null;
  returned_note: string | null;
  updated_at: string;
  penalty_pct: number;
  late_days: number;
  excused: boolean;
  reopened_until: string | null;
}

export interface NotificationsRow {
  id: string;
  kind: string;
  title: string;
  body: string;
  ref: NotificationRef;
  read_at: string | null;
  created_at: string;
}

export interface PostsRow {
  id: string;
  course_id: string;
  kind: PostKind;
  title: string;
  body: string;
  starts_at: string | null;
  ends_at: string | null;
  location: string | null;
  link: string | null;
  pinned: boolean;
  author_id: string;
  author_name: string;
  created_at: string;
  attachments: Attachment[];
}

export interface QuizKeysRow {
  question_id: string;
  answer: Json;
  explanation: string;
}

export interface QuizQuestionsRow {
  assignment_id: string;
  id: string;
  ord: number;
  kind: QuizKind;
  prompt: string;
  options: string[];
  points: number;
}

export interface RegradesRow {
  id: string;
  submission_id: string;
  assignment_id: string;
  assignment_title: string;
  student_id: string;
  student_name: string | null;
  reason: string;
  status: RegradeStatus;
  response: string | null;
  old_score: number | null;
  new_score: number | null;
  window_ends_at: string;
  created_at: string;
  decided_at: string | null;
  course_id: string;
}

export interface ReportsRow {
  id: string;
  group_id: string;
  kind: ReportKind;
  ref_id: string;
  reporter_name: string;
  reason: string;
  status: ReportStatus;
  created_at: string;
}

export interface RevisionsRow {
  submission_id: string | null;
  id: string;
  seq: number;
  at: string;
  content: RevisionContent;
  typed_chars: number;
  blocked_paste_chars: number;
  unexplained_chars: number;
  inserted_chars: number;
  assignment_id: string;
  student_id: string;
}

export interface RosterRow {
  id: string;
  course_id: string;
  roll_no: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: RosterStatus;
  user_id: string | null;
  added_at: string;
  joined_at: string | null;
}

export interface SimilarityMatchesRow {
  id: string;
  assignment_id: string;
  submission_a: string;
  submission_b: string;
  name_a: string;
  name_b: string;
  score: number;
  kind: MatchKind;
  ranges: MatchRanges;
  status: MatchStatus;
  note: string | null;
  decided_at: string | null;
}

export interface SubmissionVersionsRow {
  submission_id: string;
  version: number;
  submitted_at: string;
  content_hash: string;
  receipt_hash: string;
  snapshot: SubmissionSnapshot;
}

export interface SubmissionsRow {
  id: string;
  assignment_id: string;
  course_id: string;
  status: SubmissionStatus;
  my_status: MyStatus;
  answer_text: string;
  code: CodePayload | null;
  quiz_answers: Record<string, Json> | null;
  attachments: Attachment[];
  version: number;
  submitted_at: string | null;
  is_late: boolean;
  receipt_hash: string | null;
  auto_score: number | null;
  score: number | null;
  feedback: string | null;
  rubric_scores: Json | null;
  grade_published_at: string | null;
  returned_note: string | null;
  updated_at: string;
  student_id: string;
  student_name: string;
  roll_no: string | null;
  unexplained_chars: number;
  paste_blocked: number;
  similarity_max: number | null;
  risk: Risk;
  flags: SubmissionFlags;
}

export interface TestCasesProfRow {
  id: string;
  assignment_id: string;
  ord: number;
  name: string;
  stdin: string;
  expected_stdout: string;
  is_hidden: boolean;
  points: number;
  compare: CompareMode;
}

export interface Views {
  v_admin_overview: AdminOverviewRow;
  v_admin_config: AdminConfigRow;
  v_admin_institutions: AdminInstitutionsRow;
  v_admin_pending_faculty: AdminPendingFacultyRow;
  v_agenda: AgendaRow;
  v_assignments: AssignmentsRow;
  v_class_health: ClassHealthRow;
  v_code_runs: CodeRunsRow;
  v_course_members: CourseMembersRow;
  v_course_progress: CourseProgressRow;
  v_courses: CoursesRow;
  v_doubt_replies: DoubtRepliesRow;
  v_doubts: DoubtsRow;
  v_grade_book: GradeBookRow;
  v_group_comments: GroupCommentsRow;
  v_group_members: GroupMembersRow;
  v_group_posts: GroupPostsRow;
  v_groups: GroupsRow;
  v_integrity_summary: IntegritySummaryRow;
  v_languages: LanguagesRow;
  v_me: MeRow;
  v_mod_log: ModLogRow;
  v_my_cases: MyCasesRow;
  v_my_stats: MyStatsRow;
  v_my_submissions: MySubmissionsRow;
  v_notifications: NotificationsRow;
  v_posts: PostsRow;
  v_quiz_keys: QuizKeysRow;
  v_quiz_questions: QuizQuestionsRow;
  v_regrade_windows: RegradeWindowsRow;
  v_regrades: RegradesRow;
  v_reports: ReportsRow;
  v_revisions: RevisionsRow;
  v_roster: RosterRow;
  v_similarity_matches: SimilarityMatchesRow;
  v_submission_versions: SubmissionVersionsRow;
  v_submissions: SubmissionsRow;
  v_test_cases_prof: TestCasesProfRow;
}
export type ViewName = keyof Views;
export type ViewRow<K extends ViewName> = Views[K];

// ---- RPC results that are jsonb in SQL -----------------------------------------------------------
export interface SubmitResult { submission_id: string; version: number; submitted_at: string; is_late: boolean; receipt_hash: string; auto_score: number | null }
export interface UploadSlot { attachment_id: string; bucket: StorageBucket; path: string }
export interface RosterInput { roll_no: string; full_name: string; email?: string | null; phone?: string | null }
export interface RosterImportResult { added: number; updated: number; skipped: number; errors: { row: number; reason: ErrorCode | string }[] }
export interface ClaimRosterResult { joined_course_ids: string[] }
export interface WeeklyRecap {
  week_start: string; submitted: number; on_time: number; graded: number; avg_score_pct: number | null; streak_current: number; streak_best: number;
  due_next_week: number; doubts_answered: number;
}
export interface LogEditorEvent { t?: number; type: EditorEventType; n?: number }

export interface CreateAssignmentPayload {
  kind: AssignmentKind; title: string; instructions?: string; points?: number; due_at?: string | null; publish_at?: string | null;
  late_policy?: LatePolicy; allow_resubmit?: boolean; settings?: AssignmentSettings; rubric?: RubricItem[]; starter_files?: Record<string, string>;
  attachment_ids?: string[]; status?: 'draft' | 'scheduled' | 'published';
}
export type UpdateAssignmentPatch = Partial<Omit<CreateAssignmentPayload, 'kind' | 'status'>>;
export interface QuizQuestionInput { kind: QuizKind; prompt: string; options?: string[]; points?: number; answer: number | number[] | string | string[]; explanation?: string }
export interface TestCaseInput { name: string; stdin?: string; expected_stdout?: string; is_hidden?: boolean; points?: number; compare?: CompareMode }
export interface CoursePatch { code?: string; title?: string; term?: string | null; description?: string; color?: string; enrollment_mode?: EnrollmentMode; regrade_window_days?: number }
export interface PostPatch { title?: string; body?: string; starts_at?: string | null; ends_at?: string | null; location?: string | null; link?: string | null; pinned?: boolean; attachment_ids?: string[] }
export interface RosterPatch { roll_no?: string; full_name?: string; email?: string | null; phone?: string | null }

// ---- RPC signatures (supabase.schema('turnin').rpc(name, args)) ---------------------------------
export interface Rpcs {
  admin_add_faculty_email: { Args: { p_institution: string; p_email: string }; Returns: null };
  admin_decide_faculty: { Args: { p_user: string; p_approve: boolean }; Returns: null };
  admin_remove_faculty_email: { Args: { p_institution: string; p_email: string }; Returns: null };
  admin_set_config: { Args: { p_key: string; p_value: Json }; Returns: null };
  admin_upsert_institution: { Args: { p_id: string; p_name: string; p_domains: string[]; p_auto_approve: boolean }; Returns: string };
  archive_course: { Args: { p_course: string; p_archived: boolean }; Returns: null };
  ask_doubt: { Args: { p_course: string; p_assignment?: string | null; p_question_ref?: string | null; p_title?: string | null; p_body?: string | null; p_visibility?: DoubtVisibility | null; p_anonymous?: boolean | null; p_attachment_ids?: string[] | null }; Returns: string };
  claim_roster: { Args: Record<string, never>; Returns: ClaimRosterResult };
  close_assignment: { Args: { p_id: string }; Returns: null };
  comment_group_post: { Args: { p_post: string; p_body: string }; Returns: string };
  complete_onboarding: { Args: { p_role: UserRole; p_full_name: string; p_roll_no?: string | null; p_avatar_code?: string | null }; Returns: MeRow };
  create_assignment: { Args: { p_course: string; p_payload: CreateAssignmentPayload }; Returns: string };
  create_course: { Args: { p_code: string; p_title: string; p_term?: string | null; p_description?: string | null; p_color?: string | null }; Returns: string };
  create_group: { Args: { p_name: string; p_topic?: string | null; p_description?: string | null; p_rules?: string | null; p_visibility?: GroupVisibility | null }; Returns: string };
  create_group_post: { Args: { p_group: string; p_title: string; p_body: string; p_attachment_ids?: string[] | null }; Returns: string };
  create_post: { Args: { p_course: string; p_kind: PostKind; p_title: string; p_body?: string | null; p_starts_at?: string | null; p_ends_at?: string | null; p_location?: string | null; p_link?: string | null; p_attachment_ids?: string[] | null; p_pinned?: boolean | null }; Returns: string };
  create_upload_slot: { Args: { p_scope: UploadScope; p_ref: string; p_filename: string; p_mime: string; p_size: number }; Returns: UploadSlot };
  decide_match: { Args: { p_match: string; p_status: MatchStatus; p_note?: string | null }; Returns: null };
  decide_regrade: { Args: { p_request: string; p_decision: RegradeDecision; p_response?: string | null; p_new_score?: number | null }; Returns: null };
  delete_assignment: { Args: { p_id: string }; Returns: null };
  delete_post: { Args: { p_post: string }; Returns: null };
  excuse_student: { Args: { p_assignment: string; p_student: string; p_excused?: boolean | null }; Returns: null };
  grade_submission: { Args: { p_submission: string; p_score: number; p_feedback?: string | null; p_rubric_scores?: Json | null; p_publish?: boolean | null }; Returns: null };
  join_course: { Args: { p_join_code: string }; Returns: string };
  join_group: { Args: { p_group: string }; Returns: null };
  leave_course: { Args: { p_course: string }; Returns: null };
  leave_group: { Args: { p_group: string }; Returns: null };
  like_group_post: { Args: { p_post: string; p_on?: boolean | null }; Returns: null };
  log_editor_events: { Args: { p_session: string; p_events: LogEditorEvent[] }; Returns: null };
  mark_answer: { Args: { p_reply: string; p_on?: boolean | null }; Returns: null };
  mark_helpful: { Args: { p_reply: string; p_on?: boolean | null }; Returns: null };
  mark_notifications_read: { Args: { p_ids?: string[] | null }; Returns: null };
  moderate: { Args: { p_report: string; p_action: Extract<ModAction, 'remove' | 'restore' | 'warn' | 'dismiss'>; p_reason: string }; Returns: null };
  moderate_member: { Args: { p_group: string; p_user: string; p_action: Extract<ModAction, 'warn' | 'ban' | 'unban' | 'promote' | 'demote'>; p_reason: string }; Returns: null };
  open_case: { Args: { p_match: string; p_submission: string; p_note?: string | null }; Returns: string };
  publish_assignment: { Args: { p_id: string }; Returns: null };
  publish_grades: { Args: { p_assignment: string }; Returns: number };
  register_push_token: { Args: { p_token: string; p_platform: PushPlatform }; Returns: null };
  remove_member: { Args: { p_course: string; p_user: string }; Returns: null };
  reply_doubt: { Args: { p_doubt: string; p_body: string; p_is_answer?: boolean | null; p_attachment_ids?: string[] | null }; Returns: string };
  report_content: { Args: { p_kind: ReportKind; p_ref: string; p_reason: string }; Returns: string };
  request_regrade: { Args: { p_submission: string; p_reason: string }; Returns: string };
  request_similarity_run: { Args: { p_assignment: string }; Returns: string };
  resolve_case: { Args: { p_case: string; p_outcome: CaseOutcome; p_note?: string | null }; Returns: null };
  respond_to_case: { Args: { p_case: string; p_text: string }; Returns: null };
  return_submission: { Args: { p_submission: string; p_note?: string | null }; Returns: null };
  roster_add: { Args: { p_course: string; p_roll_no: string; p_full_name: string; p_email?: string | null; p_phone?: string | null }; Returns: string };
  roster_import: { Args: { p_course: string; p_rows: RosterInput[] }; Returns: RosterImportResult };
  roster_remove: { Args: { p_course: string; p_roster: string }; Returns: null };
  roster_update: { Args: { p_roster: string; p_patch: RosterPatch }; Returns: null };
  rotate_join_code: { Args: { p_course: string }; Returns: string };
  save_draft: { Args: { p_assignment: string; p_answer_text?: string | null; p_code?: CodePayload | null; p_quiz?: Record<string, Json> | null; p_attachment_ids?: string[] | null }; Returns: MySubmissionsRow };
  save_revision: { Args: { p_session: string; p_content: RevisionContent; p_typed_chars?: number | null; p_blocked_paste_chars?: number | null }; Returns: null };
  set_doubt_status: { Args: { p_doubt: string; p_status: DoubtStatus }; Returns: null };
  set_group_role: { Args: { p_group: string; p_user: string; p_role: Exclude<GroupRole, 'owner'> }; Returns: null };
  set_member_role: { Args: { p_course: string; p_user: string; p_role: MemberRole }; Returns: null };
  set_quiz_questions: { Args: { p_assignment: string; p_questions: QuizQuestionInput[] }; Returns: null };
  set_test_cases: { Args: { p_assignment: string; p_tests: TestCaseInput[] }; Returns: null };
  similar_doubts: { Args: { p_course: string; p_text: string }; Returns: DoubtsRow[] };
  start_editor_session: { Args: { p_assignment: string }; Returns: string };
  submit: { Args: { p_assignment: string }; Returns: SubmitResult };
  unregister_push_token: { Args: { p_token: string }; Returns: null };
  unsubmit: { Args: { p_assignment: string }; Returns: null };
  update_assignment: { Args: { p_id: string; p_patch: UpdateAssignmentPatch }; Returns: null };
  update_course: { Args: { p_course: string; p_patch: CoursePatch }; Returns: null };
  update_post: { Args: { p_post: string; p_patch: PostPatch }; Returns: null };
  update_profile: { Args: { p_full_name?: string | null; p_roll_no?: string | null; p_avatar_code?: string | null; p_accent_theme?: string | null; p_theme_pref?: ThemePref | null }; Returns: MeRow };
  weekly_recap: { Args: Record<string, never>; Returns: WeeklyRecap };
  withdraw_regrade: { Args: { p_request: string }; Returns: null };
}
export type RpcName = keyof Rpcs;
export type RpcArgs<K extends RpcName> = Rpcs[K]['Args'];
export type RpcReturns<K extends RpcName> = Rpcs[K]['Returns'];

/** Realtime: subscribe to postgres_changes on schema `turnin` for `notifications` (filter user_id=eq.<me>) and `doubt_events`
 * (filter course_id=eq.<course>); on any event refetch v_notifications / v_doubts / v_doubt_replies. Rows carry no identities. */
export interface DoubtEvent { id: number; course_id: string; doubt_id: string; kind: 'doubt' | 'reply' | 'status'; audience: 'course' | 'staff'; created_at: string }
export interface NotificationTableRow { id: string; user_id: string; kind: NotificationKind; title: string; body: string; ref: NotificationRef; read_at: string | null; created_at: string }

/** Professor-side integrity case row (`turnin.v_cases`, migration 13). Students use `MyCasesRow`. */
export type CasesRow = {
  id: string;
  assignment_id: string;
  assignment_title: string;
  submission_id: string;
  student_id: string;
  student_name: string;
  match_id: string | null;
  status: 'open' | 'responded' | 'resolved';
  professor_note: string | null;
  student_response: string | null;
  outcome: 'cleared' | 'warning' | 'penalty' | 'referred' | null;
  resolution_note: string | null;
  created_at: string;
  responded_at: string | null;
  resolved_at: string | null;
};
