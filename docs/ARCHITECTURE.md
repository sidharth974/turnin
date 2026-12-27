# Turnin architecture and API contract

This file is the contract between the workstreams (database, edge functions, code runner, app, marketing site). If you must deviate, change this file in the same change and say so.

## 0. Decisions (locked)
- **One app, web + mobile.** `apps/mobile` is Expo / React Native / Expo Router and also builds for web (`expo export -p web`). Same code, responsive layouts (sidebar on wide screens, tabs on narrow).
- **Backend:** shared Supabase project (see CLAUDE.md namespacing rules). Everything lives in Postgres schema **`turnin`**; the schema is exposed to PostgREST. Clients call `supabase.schema('turnin').rpc(...)` and read views with `supabase.schema('turnin').from('v_...')`. Storage buckets `turnin-*`, edge functions `turnin-*`, cron jobs `turnin-*`, config in `turnin.app_config`.
- **Code execution** cannot run on Supabase. A separate **runner service** (`services/runner`, Docker, self-hosted) executes untrusted code in locked-down containers. The edge function `turnin-code` is the only caller (shared HMAC secret). Clients never talk to the runner.
- **Clients never write tables.** Only RPCs (SECURITY DEFINER, `set search_path = ''`) write. RLS is enabled on every table; the `authenticated` role gets SELECT only on views, and no direct table privileges. Triggers enforce deadlines, state machine, ownership, limits.
- **Identity:** `auth.users` is shared with Opinion Threads. Turnin never reads `public.profiles`. Its own table is `turnin.profiles`, created lazily by `complete_onboarding`.
- **Roles:** `student`, `professor`, `admin` (admin = owner email in `turnin.app_config.owner_email`). A professor must be on an institution domain and is `pending` until approved by an admin (or auto-approved if the email is in `turnin.faculty_allowlist`). Students are active immediately if their email domain belongs to an institution.
- **Integrity position (be honest in UI/marketing copy):** paste is blocked inside the editor and every attempt is logged; the server also detects "unexplained" inserted characters (text that appeared without keystrokes); cohort similarity uses token fingerprinting (winnowing). The tool flags, the professor decides, the student can respond. No AI-text detector.

## 1. Data model (schema `turnin`)
`app_config(key, value jsonb)`, `institutions(id, name, domains text[], auto_approve_faculty bool)`, `faculty_allowlist(institution_id, email)`, `profiles(id=auth.users.id, institution_id, role, status, full_name, roll_no, avatar_code, accent_theme, theme_pref, streak_current, streak_best, last_on_time_on, created_at)`, `push_tokens`, `languages(id, label, version, ext, editor_mode, enabled)`, `courses`, `course_members(role student|ta|professor)`, `course_roster(id, course_id, roll_no, full_name, email, phone E.164, status invited|joined|removed, user_id, joined_at)` with unique (course, lower(email)), (course, phone), (course, roll_no) and at least one of email/phone, `course_posts(kind announcement|note|schedule)`, `assignments(kind written|file|code|quiz)`, `quiz_questions`, `quiz_keys` (professor-only), `test_cases` (hidden ones professor-only), `submissions`, `submission_versions` (immutable, hash receipts), `attachments`, `code_runs`, `editor_sessions`, `draft_revisions`, `integrity_stats`, `similarity_matches`, `integrity_cases`, `doubts`, `doubt_replies`, `doubt_reactions`, `regrade_requests`, `notifications`, `audit_log`, `groups`, `group_members`, `group_posts`, `group_comments`, `group_reactions`, `reports`, `mod_log`.

**Roster enrollment (genuine students policy).** Courses default to `enrollment_mode = 'roster'`: only students the professor has put on the course roster can be members. A professor adds students one by one or bulk-imports rows (roll no, name, email and/or phone). Students are auto-added the moment their *verified* identity (confirmed `auth.users.email` or confirmed `auth.users.phone`) matches a roster row: at onboarding, at every sign-in (`claim_roster()`), and immediately when a professor adds a row for an already-registered user. Unverified identifiers never match. `enrollment_mode = 'code'` (optional per course) additionally allows join-by-code; `join_course` in roster mode only succeeds for rostered students (`not_on_roster` otherwise). A student whose email domain is unknown but who is on a roster may onboard; their institution comes from the course.

Submission state machine: `draft -> submitted -> graded -> returned`; `returned` (sent back for rework) goes to `draft`. Display status for students (`my_status`): `missing | draft | submitted | late | graded | returned | excused`. Grades are invisible to students until `grade_published_at` is set. Submissions are immutable once the deadline (plus the late-policy cutoff) passes. Every submit appends a `submission_versions` row with `receipt_hash = sha256(submission_id || version || content_hash || submitted_at)`.

## 2. Reads (views; all filter by `auth.uid()` internally)
Columns shown are the contract. Extra columns are allowed, removing/renaming is not.

- `v_me`: id, email, full_name, role, status, institution_id, institution_name, roll_no, avatar_code, accent_theme, theme_pref, streak_current, streak_best, is_admin.
- `v_languages`: id, label, version, ext, editor_mode.
- `v_courses`: id, code, title, term, description, color, owner_id, owner_name, my_role, join_code (professors only, else null), student_count, open_assignments, regrade_window_days, archived.
- `v_roster` (professors of the course): id, course_id, roll_no, full_name, email, phone, status (`invited|joined|removed`), user_id, added_at, joined_at.
- `v_course_members`: course_id, user_id, full_name, roll_no (professors only), avatar_code, role, joined_at.
- `v_posts`: id, course_id, kind, title, body, starts_at, ends_at, location, link, pinned, author_id, author_name, created_at, attachments (jsonb array of {id,name,mime,size,bucket,path}).
- `v_agenda`: course_id, course_code, kind (`assignment_due|schedule`), ref_id, title, at, ends_at.
- `v_assignments`: id, course_id, course_code, course_title, kind, title, instructions, points, due_at, publish_at, status (`draft|scheduled|published|closed`), late_policy ({allow_late, penalty_per_day, cutoff_at}), allow_resubmit, settings (jsonb: allowed_ext[], max_files, max_mb, paste_policy, languages[], time_limit_ms, memory_mb, show_hidden_results, require_text), rubric (jsonb [{id,label,points}]), starter_files (jsonb {name:content}), attachments, visible_tests (jsonb [{id,name,stdin,expected_stdout,points}]), hidden_test_count, created_at; student-only: my_status, my_score (only if published); professor-only: student_count, submitted_count, graded_count.
- `v_quiz_questions`: assignment_id, id, ord, kind (`mcq|multi|short`), prompt, options (jsonb string[]), points. `v_quiz_keys` (professors): question_id, answer (jsonb), explanation.
- `v_test_cases_prof`: id, assignment_id, ord, name, stdin, expected_stdout, is_hidden, points, compare (`exact|trim|tokens`).
- `v_my_submissions`: id, assignment_id, course_id, status, my_status, answer_text, code (jsonb {language, files:{name:content}}), quiz_answers, attachments, version, submitted_at, is_late, receipt_hash, auto_score, score (null until published), feedback, rubric_scores, grade_published_at, returned_note, updated_at.
- `v_submissions` (professors): same plus student_id, student_name, roll_no, score always visible, unexplained_chars, paste_blocked, similarity_max (0..1), risk (`low|medium|high`), flags (jsonb).
- `v_submission_versions`: submission_id, version, submitted_at, content_hash, receipt_hash, snapshot (jsonb; professors and the owner only).
- `v_code_runs`: id, submission_id, assignment_id, student_id, kind (`run|test|grade`), language, status (`ok|compile_error|runtime_error|timeout|memory|rejected`), passed, total, score, results (jsonb; hidden test details stripped for students), created_at.
- `v_revisions` (professor/owner): submission_id, id, seq, at, content (jsonb), typed_chars, blocked_paste_chars, unexplained_chars.
- `v_integrity_summary` (professor): submission_id, assignment_id, student_id, typed_chars, blocked_paste_chars, unexplained_chars, blur_count, blur_seconds, revisions, active_minutes, risk, reasons (text[]).
- `v_similarity_matches` (professor): id, assignment_id, submission_a, submission_b, name_a, name_b, score, kind (`code|text`), ranges (jsonb {a:[[start,end]], b:[[start,end]]}), status (`open|dismissed|confirmed`), note, decided_at.
- `v_my_cases` (student): id, assignment_id, assignment_title, status, professor_note, my_response, created_at. Never reveals the other student.
- `v_doubts`: id, course_id, assignment_id, question_ref, title, body, visibility (`private|public`), status (`open|answered|resolved`), author_id (null when anonymous to peers and viewer is not professor/author), author_name (`Anonymous` likewise), is_mine, reply_count, helpful_count, created_at, answered_at, sla_due_at, attachments.
- `v_doubt_replies`: id, doubt_id, author_id, author_name, author_role, body, is_answer, helpful_count, i_marked_helpful, created_at, attachments.
- `v_regrades`: id, submission_id, assignment_id, assignment_title, student_id, student_name (professors), reason, status (`open|accepted|rejected|withdrawn`), response, old_score, new_score, window_ends_at, created_at, decided_at.
- `v_notifications`: id, kind, title, body, ref (jsonb {type,id,course_id}), read_at, created_at.
- `v_my_stats`: streak_current, streak_best, submitted_total, on_time_total, on_time_rate, avg_score_pct, due_this_week, open_doubts.
- `v_course_progress` (student): course_id, graded_count, submitted_count, total_assignments, avg_score_pct, progress (0..1).
- `v_grade_book` (professor): course_id, assignment_id, student_id, student_name, roll_no, status, score, points, is_late.
- `v_class_health` (professor): course_id, student_id, student_name, submitted, missing, late, avg_score_pct, last_active_at, at_risk.
- `v_groups`: id, institution_id, name, topic, description, rules, visibility, owner_id, member_count, my_role (null if not a member), created_at.
- `v_group_members`: group_id, user_id, full_name, avatar_code, role (`member|moderator|owner`), joined_at.
- `v_group_posts`: id, group_id, author_id, author_name, avatar_code, title, body, attachments, comment_count, like_count, i_liked, removed (bool), created_at.
- `v_group_comments`: id, post_id, author_id, author_name, avatar_code, body, removed, created_at.
- `v_reports` (moderators): id, group_id, kind (`post|comment`), ref_id, reporter_name, reason, status (`open|actioned|dismissed`), created_at.
- `v_mod_log` (every group member, and public inside the institution): id, group_id, moderator_name, action (`remove|restore|warn|ban|unban|dismiss|promote|demote`), target_name, reason, created_at.
- `v_admin_pending_faculty` (admin): user_id, email, full_name, institution_name, created_at. `v_admin_overview` (admin): users, students, professors, courses, submissions, open_reports.

## 3. Writes (RPCs, schema `turnin`; all raise a stable error code as the message, e.g. `deadline_passed`, `not_member`, `forbidden`, `invalid_input`)
Profile / admin
- `complete_onboarding(p_role text, p_full_name text, p_roll_no text default null, p_avatar_code text default null)` returns `v_me` row.
- `update_profile(p_full_name text default null, p_roll_no text default null, p_avatar_code text default null, p_accent_theme text default null, p_theme_pref text default null)`.
- `register_push_token(p_token text, p_platform text)`, `unregister_push_token(p_token text)`.
- `admin_decide_faculty(p_user uuid, p_approve bool)`, `admin_upsert_institution(p_id uuid, p_name text, p_domains text[], p_auto_approve bool)`, `admin_set_config(p_key text, p_value jsonb)`.

Courses and stream
- `create_course(p_code text, p_title text, p_term text, p_description text, p_color text)` returns uuid. `update_course(p_course uuid, p_patch jsonb)`, `archive_course(p_course uuid, p_archived bool)`, `rotate_join_code(p_course uuid)` returns text.
- `roster_add(p_course uuid, p_roll_no text, p_full_name text, p_email text, p_phone text)` returns uuid. `roster_import(p_course uuid, p_rows jsonb)` (`[{roll_no,full_name,email,phone}]`, up to 2000 rows, upsert by roll_no/email/phone, normalises emails to lowercase and phones to E.164) returns `{added, updated, skipped, errors:[{row,reason}]}`. `roster_update(p_roster uuid, p_patch jsonb)`, `roster_remove(p_course uuid, p_roster uuid)` (also removes membership). `claim_roster()` returns `{joined_course_ids uuid[]}` (idempotent; the app calls it after every sign-in and after onboarding). Course patch key `enrollment_mode` (`roster|code`).
- `join_course(p_join_code text)` returns uuid (roster mode: only for rostered students, else `not_on_roster`). `leave_course(p_course uuid)`. `remove_member(p_course uuid, p_user uuid)`. `set_member_role(p_course uuid, p_user uuid, p_role text)`.
- `create_post(p_course uuid, p_kind text, p_title text, p_body text, p_starts_at timestamptz, p_ends_at timestamptz, p_location text, p_link text, p_attachment_ids uuid[], p_pinned bool)` returns uuid. `update_post(p_post uuid, p_patch jsonb)`, `delete_post(p_post uuid)`.

Assignments
- `create_assignment(p_course uuid, p_payload jsonb)` returns uuid. Payload keys: kind, title, instructions, points, due_at, publish_at, late_policy, allow_resubmit, settings, rubric, starter_files, attachment_ids, status (`draft` or `scheduled`/`published`).
- `update_assignment(p_id uuid, p_patch jsonb)`, `publish_assignment(p_id uuid)`, `close_assignment(p_id uuid)`, `delete_assignment(p_id uuid)` (only when no submissions).
- `set_quiz_questions(p_assignment uuid, p_questions jsonb)` (`[{kind,prompt,options,points,answer,explanation}]`, replaces all), `set_test_cases(p_assignment uuid, p_tests jsonb)` (`[{name,stdin,expected_stdout,is_hidden,points,compare}]`, replaces all).

Submissions and grading
- `save_draft(p_assignment uuid, p_answer_text text, p_code jsonb, p_quiz jsonb, p_attachment_ids uuid[])` returns `v_my_submissions` row. Rejected after cutoff.
- `submit(p_assignment uuid)` returns `{submission_id, version, submitted_at, is_late, receipt_hash, auto_score}`. Quiz: auto-graded here. Code: requires a `grade` run of the identical code hash (made by the edge function), otherwise error `grade_run_required`.
- `unsubmit(p_assignment uuid)` (only before cutoff and when `allow_resubmit`).
- `grade_submission(p_submission uuid, p_score numeric, p_feedback text, p_rubric_scores jsonb, p_publish bool)`, `publish_grades(p_assignment uuid)`, `return_submission(p_submission uuid, p_note text)`, `excuse_student(p_assignment uuid, p_student uuid, p_excused bool)`.
- Private (service role only). Real schema name is `turnin_private` (`private` is not available in the shared project); it is NOT exposed through PostgREST. Edge functions call the thin wrappers `turnin.svc_record_code_run(p_student, p_assignment, p_kind, p_code, p_status, p_passed, p_total, p_score, p_results)`, `turnin.svc_finalize_attachment(p_attachment, p_ok, p_reason, p_size, p_sha256)`, `turnin.svc_store_similarity(p_assignment, p_matches)`, `turnin.svc_effective_cutoff(p_assignment, p_student)`, `turnin.svc_claim_pushes(p_limit)` (EXECUTE for `service_role` only). `turnin_private.tick()` is the pg_cron job `turnin-tick` (every minute) and calls `turnin-push` / `turnin-similarity` through pg_net with header `x-cron-secret` (secret `cron_secret` in `turnin_private.secrets` or Vault `turnin_cron_secret`; URL in `app_config.functions_url`). The code hash is canonical: sha256(`language` + LF + files sorted by name as `name` + U+0002 + `content`, joined by U+0001); only the DB computes it (`record_code_run` and `submit` use the same function).
- Realtime: the publication contains `turnin.notifications` (own rows via RLS) and `turnin.doubt_events` (identity-free change feed, `course_id`, `doubt_id`, `kind`, `audience`; refetch `v_doubts` / `v_doubt_replies` on an event). `doubts` / `doubt_replies` themselves are NOT published because they carry the author id of anonymous doubts.
- Extras beyond the list above: `request_similarity_run(p_assignment)` (professor), `admin_add_faculty_email(p_institution, p_email)` (admin), views carry extra columns (see `docs/DB.md`).

Files (private buckets `turnin-submissions`, `turnin-materials`; object path `{uid}/{attachment_id}/{filename}`)
- `create_upload_slot(p_scope text, p_ref uuid, p_filename text, p_mime text, p_size bigint)` returns `{attachment_id, bucket, path}`. Scopes: `submission` (ref = assignment id), `assignment`/`post` (ref = course id, professors), `doubt` (ref = course id), `group` (ref = group id).
- Client uploads to `path`, then calls edge function `turnin-finalize {attachment_id}` which validates size, extension, magic bytes, dangerous content; sets `ready` or `rejected` with a reason. Only `ready` attachments can be passed to RPCs (`p_attachment_ids`).
- Reading: `supabase.storage.from(bucket).createSignedUrl(path, 300)`; storage SELECT policy delegates to `turnin.can_read_attachment(bucket, path)`.

Editor telemetry (code and written assignments)
- `start_editor_session(p_assignment uuid)` returns uuid. `log_editor_events(p_session uuid, p_events jsonb)` (`[{t,type,n}]` with types `paste_blocked|blur|focus|run|key_burst`, rate limited). `save_revision(p_session uuid, p_content jsonb, p_typed_chars int, p_blocked_paste_chars int)`. Triggers aggregate into `integrity_stats` and compute `unexplained_chars = max(0, inserted_chars - typed_chars)`.

Integrity
- `decide_match(p_match uuid, p_status text, p_note text)`, `open_case(p_match uuid, p_submission uuid, p_note text)`, `respond_to_case(p_case uuid, p_text text)`, `resolve_case(p_case uuid, p_outcome text, p_note text)`.

Doubts and redressal
- `ask_doubt(p_course uuid, p_assignment uuid, p_question_ref text, p_title text, p_body text, p_visibility text, p_anonymous bool, p_attachment_ids uuid[])` returns uuid. `reply_doubt(p_doubt uuid, p_body text, p_is_answer bool, p_attachment_ids uuid[])`, `set_doubt_status(p_doubt uuid, p_status text)`, `mark_helpful(p_reply uuid, p_on bool)`, `similar_doubts(p_course uuid, p_text text)` returns `v_doubts` rows (top 5, trigram).
- `request_regrade(p_submission uuid, p_reason text)`, `withdraw_regrade(p_request uuid)`, `decide_regrade(p_request uuid, p_decision text, p_response text, p_new_score numeric)`.

Notifications
- `mark_notifications_read(p_ids uuid[] default null)`, `weekly_recap()` returns jsonb.

Community
- `create_group(p_name text, p_topic text, p_description text, p_rules text, p_visibility text)`, `join_group(p_group uuid)`, `leave_group(p_group uuid)`, `set_group_role(p_group uuid, p_user uuid, p_role text)`, `create_group_post(p_group uuid, p_title text, p_body text, p_attachment_ids uuid[])`, `comment_group_post(p_post uuid, p_body text)`, `like_group_post(p_post uuid, p_on bool)`, `report_content(p_kind text, p_ref uuid, p_reason text)`, `moderate(p_report uuid, p_action text, p_reason text)`, `moderate_member(p_group uuid, p_user uuid, p_action text, p_reason text)` (every action is written to `mod_log`; reasons mandatory). Real names only, always.

## 4. Edge functions (Deno, `supabase/functions/turnin-*`, shared code in `supabase/functions/_shared`)
All require a user JWT unless noted, validate input, rate-limit, never trust client claims.
- `turnin-finalize` `{attachment_id}`: validates and marks the attachment.
- `turnin-code` `{action:'run'|'test'|'submit', assignment_id, language, files:{name:content}, stdin?}`: `run` = free run with the student's stdin (no grading, rate limited); `test` = run the visible tests; `submit` = save draft, run ALL tests (hidden included), record a `grade` run, call `submit`. Returns the run result (hidden test inputs/expected output stripped).
- `turnin-similarity` `{assignment_id}`: professor or service role. Pulls all submissions, runs token winnowing (code) / shingling (text), stores matches through `turnin.svc_store_similarity`.
- `turnin-push` (service role, called from `turnin_private.tick()` via pg_net): sends Expo push messages for unsent `notifications`.
- `turnin-delete-account`: deletes the caller's Turnin data (profile, memberships, submissions, files) and then the auth user only if the user has no Opinion Threads profile; otherwise only Turnin data.

Shared pure logic (jest-tested, no Deno APIs): `_shared/similarity.ts` (tokenizer, winnowing, matched ranges), `_shared/file-checks.ts` (magic bytes, dangerous content), `_shared/compare.ts` (output comparison modes), `_shared/risk.ts` (risk scoring from stats).

## 5. Runner service (`services/runner`)
Node 20 HTTP service. `POST /run` with HMAC header `x-turnin-sig` = HMAC-SHA256(secret, timestamp + body), `x-turnin-ts` (reject if older than 60 s). Body `{language, files, stdin, time_limit_ms, memory_mb}` returns `{status, stdout, stderr, exit_code, time_ms, memory_kb, compile_output}`. Each run: a fresh Docker container, `--network none`, `--read-only` root with tmpfs workdir, `--memory`, `--cpus 1`, `--pids-limit`, `--cap-drop ALL`, `--security-opt no-new-privileges`, non-root user, wall-clock timeout kill, output capped (64 KB). Concurrency queue with a cap. Languages from `languages.json` (image, compile cmd, run cmd, ext). `/health` and `/languages` endpoints. Deployment: `docker-compose.yml`, `docs/RUNNER.md`.

## 6. App (`apps/mobile/src`)
```
app/                 expo-router routes (see below)
components/ui/       design primitives (tokens only)
components/          shared composites
features/<area>/     screens' building blocks per area (student, professor, codelab, integrity, doubts, community, notifications)
lib/api/<area>.ts    one file per area: typed wrappers over views/RPCs/edge functions, React Query hooks
lib/                 pure logic (jest tests in lib/__tests__)
providers/           auth, profile, theme, toast
theme/               tokens + provider
```
Routes: `/login`, `/onboarding`, `/pending` (professor awaiting approval), `/(app)/...` guarded by `useMe()`. Role decides the shell: `/(app)/(student)/{home,courses,agenda,community,profile}`, `/(app)/(prof)/{home,courses,reviews,community,profile}` (tabs on narrow screens, left sidebar on wide >= 900 px). Shared detail routes: `/course/[id]`, `/assignment/[id]`, `/submission/[id]`, `/doubt/[id]`, `/group/[id]`, `/notifications`, `/admin`.
Design: calm, academic (ink on warm paper, deep indigo accent, serif display headings); see `docs/DESIGN.md`. Light default, dark supported, accent themes.

## 7. Quality bar
Typecheck, lint, jest, SQL tests (`supabase/tests/*.sql`, each in a rolled-back transaction) and runner tests must pass. No placeholder screens, no TODO stubs, no fake data in shipped code paths. Every list has loading / empty / error states. Everything user-visible is reachable from navigation.
