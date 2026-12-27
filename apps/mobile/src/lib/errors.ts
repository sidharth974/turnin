/**
 * Maps stable error codes (Postgres exception messages raised by RPCs/triggers, edge-function `{error}` codes and
 * transport failures) to user-facing copy. Add new codes here, never in screens.
 */
export const ERROR_MESSAGES: Record<string, string> = {
  // auth / account
  unauthenticated: 'Please sign in again.',
  not_authenticated: 'Please sign in again.',
  forbidden: 'You do not have permission to do that.',
  not_allowed: 'Your account is not allowed to do that.',
  not_active: 'Your account is not active yet.',
  profile_required: 'Finish setting up your profile first.',
  domain_taken: 'That email domain already belongs to another institution.',
  invalid_state: 'That change is not possible right now.',
  invalid_email: 'That email address does not look right.',
  invalid_phone: 'That phone number does not look right. Include the country code.',
  invalid_input: 'Some of the details are not valid. Check them and try again.',
  invalid_role: 'Choose Student or Professor.',
  institution_not_found: 'Your email domain is not registered with an institution yet.',
  domain_not_registered: 'Your email domain is not registered with an institution yet.',
  roll_no_required: 'Enter your roll number.',
  roll_no_taken: 'That roll number is already in use at your institution.',
  // courses / roster
  not_found: 'That item no longer exists.',
  not_member: 'You are not a member of this course.',
  not_on_roster: 'You are not on this class roster. Ask your professor to add your email or phone.',
  already_member: 'You are already in this course.',
  invalid_join_code: 'That join code is not valid.',
  course_archived: 'This course is archived.',
  roster_full: 'The roster has reached its size limit.',
  duplicate_roster_entry: 'That student is already on the roster.',
  too_many_rows: 'Too many rows: import at most 2000 students at a time.',
  // assignments / submissions
  deadline_passed: 'The deadline has passed, so this can no longer be changed.',
  not_published: 'This assignment is not published yet.',
  assignment_closed: 'This assignment is closed.',
  already_submitted: 'You have already submitted this. Unsubmit first to make changes.',
  resubmit_not_allowed: 'Resubmission is not allowed for this assignment.',
  empty_submission: 'Add an answer or an attachment before submitting.',
  grade_run_required: 'Run your code against the tests before submitting.',
  invalid_transition: 'That change is not allowed in the current state.',
  grades_locked: 'Grades are already published for this assignment.',
  invalid_score: 'That score is out of range.',
  // files
  invalid_mime: 'That file type is not supported.',
  unsupported_file: 'That file type is not supported.',
  file_too_large: 'That file is too large.',
  file_rejected: 'That file was rejected by the safety check.',
  too_many_files: 'Too many attachments.',
  too_many_pending: 'Too many uploads in progress. Try again shortly.',
  invalid_attachment: 'One of the attachments is not ready. Remove it and try again.',
  // code lab
  language_disabled: 'That language is not enabled for this assignment.',
  runner_unavailable: 'The code runner is busy or offline. Try again in a moment.',
  code_too_large: 'Your code is too large to run.',
  // doubts, regrades, groups
  regrade_window_closed: 'The regrade window for this assignment has closed.',
  regrade_exists: 'You already have an open regrade request for this.',
  doubt_closed: 'This doubt is resolved. Reopen it to reply.',
  doubt_resolved: 'This doubt is resolved. Reopen it to reply.',
  regrade_already_open: 'You already have an open regrade request for this.',
  name_taken: 'A group with that name already exists.',
  invite_only: 'This group is invite only.',
  owner_cannot_leave: 'Owners cannot leave their group. Hand it over first.',
  content_removed: 'That content was removed by a moderator.',
  already_reported: 'You already reported this.',
  mod_log_immutable: 'The moderation log cannot be edited.',
  not_group_member: 'Join the group first.',
  banned: 'You are banned from this group.',
  reason_required: 'A reason is required.',
  // codes raised by the current migrations (keep in sync with supabase/migrations)
  domain_not_allowed: 'Your email or phone is not registered with an institution yet. Ask your professor to add your email or phone to the class roster.',
  already_onboarded: 'Your profile is already set up.',
  identity_not_verified: 'Verify your email or phone number first.',
  contact_required: 'Add an email address or a phone number.',
  already_on_roster: 'That student is already on the roster.',
  duplicate_in_batch: 'Some rows in this list are duplicates.',
  not_open: 'This is not open for submissions.',
  not_submitted: 'There is no submission to change yet.',
  excused: 'You are excused from this assignment.',
  submission_immutable: 'This submission can no longer be changed.',
  already_graded: 'This submission has already been graded.',
  has_submissions: 'This cannot be deleted because students have already submitted.',
  immutable_field: 'That field cannot be changed.',
  invalid_code: 'That join code is not valid.',
  language_not_allowed: 'That language is not allowed for this assignment.',
  file_type_not_allowed: 'That file type is not allowed for this assignment.',
  attachments_not_allowed: 'This assignment does not accept attachments.',
  attachment_invalid: 'One of the attachments is not usable. Remove it and try again.',
  attachment_not_ready: 'An attachment is still being checked. Wait a moment and try again.',
  object_missing: 'The upload did not arrive. Please try the file again.',
  nothing_to_submit: 'Add an answer or an attachment before submitting.',
  quiz_needs_questions: 'Add at least one question before publishing the quiz.',
  text_too_large: 'That text is too long.',
  too_many_revisions: 'Too many saved revisions. Slow down for a moment.',
  case_already_open: 'A case is already open for this match.',
  // code lab / integrity (additive)
  runner_busy: 'The code runner is busy right now. Try again in a few seconds.',
  runner_error: 'The code runner had a problem. Try again in a moment.',
  no_visible_tests: 'This assignment has no visible tests to run.',
  files_empty: 'Add some code before running.',
  stdin_invalid: 'The input you gave is too large.',
  grading_too_slow: 'Grading took too long. Make your program faster and submit again.',
  invalid_action: 'That action is not available.',
  language_not_selected: 'Choose a language first.',
  // generic
  rate_limited: 'You are doing that too often. Try again in a moment.',
  conflict: 'That already exists.',
};

export const GENERIC_ERROR = 'Something went wrong. Please try again.';
export const OFFLINE_ERROR = 'No connection. Check your internet and try again.';

/** Extract the raw message from anything thrown. */
export function rawMessage(e: unknown): string {
  if (typeof e === 'string') return e;
  if (e && typeof e === 'object') {
    const o = e as { message?: unknown; error?: unknown };
    if (typeof o.message === 'string') return o.message;
    if (typeof o.error === 'string') return o.error;
  }
  return '';
}

/** The stable code embedded in an error ("deadline_passed", "deadline_passed: details" -> "deadline_passed"), or null. */
export function errorCode(e: unknown): string | null {
  const explicit = e && typeof e === 'object' ? (e as { appCode?: unknown }).appCode : undefined;
  if (typeof explicit === 'string') return explicit;
  const raw = rawMessage(e);
  const head = raw.split(/[:\n]/)[0].trim();
  return /^[a-z][a-z0-9_]*$/.test(head) ? head : null;
}

/** Normalised API failure: `message` is user-facing copy, `appCode` the stable machine code (or null). */
export class ApiError extends Error {
  appCode: string | null;
  status?: number;
  constructor(message: string, appCode: string | null, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.appCode = appCode;
    this.status = status;
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  const raw = rawMessage(e);
  if (!raw) return GENERIC_ERROR;
  const code = errorCode(e);
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  if (/network request failed|failed to fetch|network error|load failed|networkerror/i.test(raw)) return OFFLINE_ERROR;
  if (/invalid login credentials|otp|token has expired|token is invalid/i.test(raw)) return 'That code is not valid or has expired. Request a new one.';
  if (/jwt|token/i.test(raw) && /expired|invalid/i.test(raw)) return 'Your session expired. Please sign in again.';
  if (/sms|phone provider|unsupported phone/i.test(raw)) return 'Phone sign-in is not available right now. Use email instead.';
  if (/email rate limit|over_email_send_rate_limit|too many requests|rate limit/i.test(raw)) return ERROR_MESSAGES.rate_limited;
  return GENERIC_ERROR;
}

/** True for failures worth retrying automatically (network/5xx), false for deterministic business-rule errors. */
export function isRetryable(e: unknown): boolean {
  const code = errorCode(e);
  if (code && ERROR_MESSAGES[code]) return false;
  return /network|failed to fetch|timeout|50\d/i.test(rawMessage(e));
}
