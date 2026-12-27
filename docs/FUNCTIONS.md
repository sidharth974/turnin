# Edge functions (`supabase/functions`)

All functions are Deno, namespaced `turnin-*`, share code from `_shared/`, read and write the `turnin` schema (the service client is created with `db.schema = 'turnin'`) and authenticate inside the code (they are deployed with `--no-verify-jwt` so the platform check cannot get in the way of cron and service callers).

| function | caller | purpose |
|---|---|---|
| `turnin-finalize` | user JWT | `{attachment_id}`: downloads the uploaded object, runs `file-checks`, calls `turnin_private.finalize_attachment` (ready / rejected, the object is deleted on rejection). Idempotent. |
| `turnin-code` | user JWT | `{action: run\|test\|submit, assignment_id, language, files, stdin?}` |
| `turnin-similarity` | professor/TA JWT, or cron / service role | `{assignment_id}` runs the cohort comparison; an empty body from cron drains `turnin.similarity_queue` |
| `turnin-push` | cron / service role | sends unsent `turnin.notifications` through Expo, prunes dead tokens, checks receipts |
| `turnin-delete-account` | user JWT | `{confirm: "DELETE"}` deletes the caller's Turnin data (and the auth user when Opinion Threads does not use it) |

Errors are always `{ "error": "<stable_code>" }` with a correct status: 400 invalid input, 401 unauthenticated, 403 forbidden / not a member, 404 not found, 409 state conflict (`deadline_passed`, `already_submitted`, `not_open`, `owns_courses`), 413 too large, 429 `rate_limited` (with `Retry-After`), 502/503 runner problems, 504 `grading_too_slow`. RPC error messages from Postgres are passed through as their stable code.

## `turnin-code`
1. Authenticates, rate limits (per user, in memory per isolate: run 20/min, test 10/min, submit 6/min, max 2 concurrent executions).
2. Loads the assignment with the service role (`kind = code`). The caller must be a member of the course (from `course_members`, never from the request). Students need a `published` assignment and a time before `turnin_private.effective_cutoff` (fallback: late policy). Professors and TAs may `run` and `test` (not `submit`; their runs are not recorded).
3. The language must be listed in `assignment.settings.languages` (when set) and enabled in `turnin.languages`. Code: max 20 files, 256 KB total (`app_config.max_code_bytes` can only lower it), file names `[A-Za-z0-9_][A-Za-z0-9._-]*` up to depth 3. Limits per run come from `settings.time_limit_ms` (500..10000) and `settings.memory_mb` (32..1024).
4. `run`: one runner call with the stdin (max 64 KB); returns `{status, stdout, stderr, exit_code, time_ms, memory_kb, compile_output, truncated}`. Not stored.
5. `test`: visible tests only, sequentially, recorded as `kind = test` (students). Returns `results[]` with stdin, expected and actual output per visible test, `passed`, `total`, `score`.
6. `submit`: `save_draft` (as the user) -> all tests incl. hidden, sequentially (a compile error is reported once and fails the rest without more containers) -> `turnin_private.record_code_run(kind = grade)` -> `submit` (as the user; the DB checks that a grade run of the identical code hash exists). Hidden tests are returned as `{id, is_hidden: true}` only (plus `passed`/`status` when `settings.show_hidden_results`); `passed/total` in the response count visible tests unless that flag is set. The stored `results` keep every detail for staff (the DB view strips hidden tests for students).
7. Scoring: `earned = points` for each test whose runner status is `ok` and whose stdout matches in the test's `compare` mode (`exact | trim | tokens`, see `_shared/compare.ts`). Run status: `compile_error > timeout > memory > runtime_error > ok`.
The total time of one `submit` is bounded (110 s of the platform's 150 s); give assignments at most ~15 tests of 5 s, or lower `time_limit_ms`.

## `turnin-similarity`
Pulls every non-draft, non-excused submission of the assignment (paged), tokenises code (comments and whitespace removed, identifiers and literals normalised, k = 8 tokens, winnowing window 4; written answers: word 5-grams, window 3), excludes starter-code k-grams, prunes pairs with an inverted index, aligns the candidates and stores matches `>= app_config.similarity_min_score` through `turnin_private.store_similarity(p_assignment, p_matches)`. `ranges` are character offsets: for code they index into the files **sorted by name and joined with a single `"\n"`** (`concatFiles` in `_shared/similarity.ts`; the app must use the same rule to highlight), for written answers into `answer_text`. Fingerprints present in more than 60 % of a cohort of 12 or more are treated as boilerplate. Edge CPU limits apply: 500 submissions of ~10 KB take well under a second here. The score is the larger of the two coverage ratios (the share of each submission, excluding starter code, that is part of a matched run).

## `turnin-push`
Every tick: releases claims older than 10 min (crashed run), claims up to 200 notifications created in the last 24 h (`push_claimed_at`, atomic), looks up `push_tokens`, sends in chunks of 100 to Expo, sets `push_sent_at`, returns notifications to the queue when Expo is unreachable, deletes tokens reported `DeviceNotRegistered`. Receipts need to remember ticket ids; that needs this table (optional, the function degrades gracefully when it is missing):
```sql
create table if not exists turnin.push_tickets (
  ticket_id text primary key, token text not null, notification_id uuid, created_at timestamptz not null default now());
alter table turnin.push_tickets enable row level security;
grant all on turnin.push_tickets to service_role;
```

## Secrets and environment
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are injected by Supabase. Set the rest (never commit them):
```bash
supabase secrets set --project-ref <ref> \
  TURNIN_RUNNER_URL=https://runner.example.com \
  TURNIN_RUNNER_SECRET=<same value as services/runner RUNNER_SECRET> \
  TURNIN_CRON_SECRET=<random, same value pg_cron sends in x-cron-secret> \
  EXPO_ACCESS_TOKEN=<optional, enables Expo enhanced push security>
```
Secrets are project-wide: Opinion Threads functions see them too, hence the `TURNIN_` prefix.

## Deploy
```bash
supabase functions deploy turnin-finalize        --project-ref <ref> --no-verify-jwt
supabase functions deploy turnin-code            --project-ref <ref> --no-verify-jwt
supabase functions deploy turnin-similarity      --project-ref <ref> --no-verify-jwt
supabase functions deploy turnin-push            --project-ref <ref> --no-verify-jwt
supabase functions deploy turnin-delete-account  --project-ref <ref> --no-verify-jwt
```
Requirements on the database side: the `turnin` schema is exposed to PostgREST (Settings -> API -> Exposed schemas), `service_role` has privileges on `turnin` tables, and the `turnin_private.*` functions called by the code (`record_code_run`, `finalize_attachment`, `store_similarity`, `effective_cutoff`) are executable by `service_role` only and reachable through PostgREST (add `turnin_private` to the exposed schemas but revoke from `anon`/`authenticated`, or point `_shared/svc.ts` at `turnin.svc_*` wrappers; it is the single place that names them).

## Cron
`turnin_private.tick()` (pg_cron, every minute) calls the functions over pg_net with the shared secret, e.g.
```sql
select net.http_post(
  url     := (select value #>> '{}' from turnin.app_config where key = 'functions_url') || '/turnin-push',
  headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
             (select value from turnin_private.secrets where key = 'cron_secret')),
  body    := '{}'::jsonb);
-- same for /turnin-similarity (empty body drains similarity_queue; 1 call per minute is enough)
```
`TURNIN_CRON_SECRET` must equal that stored secret. Comparison is constant time.

## Tests
```bash
cd supabase/functions && npm ci
npm test            # similarity, file-checks, compare, risk, grading, runner client, push, rate limits
npm run typecheck   # tsc over _shared and every turnin-*/index.ts (Deno globals shimmed in deno-shims.d.ts)
```
`_shared/*` is pure TypeScript (only `auth.ts`, `svc.ts` import supabase-js) so the same files run under Deno and Node.

## Integrity: risk thresholds (`turnin.app_config`, key `risk_thresholds`)
`_shared/risk.ts` mirrors the DB trigger `turnin_private.integrity_risk()`; fields: `unexplained_medium/high`, `paste_attempts_medium/high`, `blur_count_medium/high`, `blur_seconds_medium/high`, `similarity_medium/high`, `low_typing_ratio`, `low_typing_min_chars`.

## File checks (`turnin-finalize`)
Extension allowlist (documents, images, svg, zip, Office, text, source files) with blocked extensions also rejected inside archives and behind double extensions; magic bytes per type; executables and legacy OLE Office (`.doc/.xls/.ppt`) rejected by content; PDFs containing `/JavaScript /JS /Launch /OpenAction /AA /EmbeddedFile /RichMedia /XFA` (names are de-obfuscated first); PNG/GIF with data after the end marker; images with embedded script/PHP/HTML/PDF/ZIP/PE; SVG with script, event handlers, `javascript:` URLs, `foreignObject`, entities or external references; ZIP bombs (ratio, entry count, declared size, nesting depth 2), encrypted/traversal/executable members; Office files with macros, ActiveX, DDE, external templates or non-document embedded objects. Limits: PDFs that hide actions inside compressed object streams cannot be inspected: the rest of the pipeline treats uploads as untrusted downloads (private bucket, signed URLs, `Content-Disposition: attachment` is recommended on the storage side).
