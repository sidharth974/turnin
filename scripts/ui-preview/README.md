# UI preview harness (authenticated, offline)

Screenshot or smoke-test **every screen** of the Turnin web app with realistic fake data, signed in as a student,
professor or admin, without touching the real backend.

How it works
- Builds the Expo web export against a fake backend URL (`https://preview.invalid`, fake anon key) into
  `apps/mobile/dist-preview` (gitignored; `apps/mobile/dist` is never touched). The export is rebuilt automatically when
  anything under `apps/mobile/src` or `app.json` is newer than the last build (`--rebuild` forces it, `--no-build` skips it).
- Serves it locally (SPA fallback) and drives headless Chrome through `puppeteer-core`.
- Before load it injects a fake Supabase session into `localStorage` (key `sb-preview-auth-token`, a JWT-shaped token that
  expires in 10 years; supabase-js does not verify signatures client side), plus `turnin.theme_pref`, `turnin.accent` and
  `turnin.tour_seen`.
- All requests to `preview.invalid` are answered in-process: PostgREST views (`lib/postgrest.mjs`), RPCs, auth, storage
  (signed URLs, uploads, a placeholder PDF/image), edge functions (`turnin-code`, `turnin-finalize`, `turnin-similarity`,
  `turnin-delete-account`). The Realtime websocket is replaced by a socket that never connects (the app falls back to
  pull-to-refresh, as designed). Any other network request is blocked, so it works fully offline.
- Per page it records console errors, uncaught exceptions, failed (4xx/5xx) requests, horizontal overflow (document and
  individual elements, ignoring clipped scroll containers), the app's own "Something went wrong" error states, and
  suspicious text (`NaN`, `undefined`, `[object Object]`, `Invalid Date`).
- Animations are disabled through `prefers-reduced-motion`, so screenshots are stable.

## Run

```bash
# one-time: puppeteer-core must be resolvable. Resolution order: $PUPPETEER_CORE_PATH (a node_modules dir),
# scripts/ui-preview/node_modules, the agent scratchpad node_modules. To install locally (gitignored):
(cd scripts/ui-preview && npm i puppeteer-core --no-save --prefix .)
# Chrome: /Applications/Google Chrome.app/... by default, override with CHROME_PATH.

node scripts/ui-preview/run.mjs --role student --all --out /tmp/shots/student         # every route, 1440+390, light+dark
node scripts/ui-preview/run.mjs --role prof --routes /prof/home,/course/<id> --widths 390 --themes dark --out DIR
node scripts/ui-preview/run.mjs --role student --list                                  # print the routes of a role
node scripts/ui-preview/run.mjs --role admin --route-check                             # smoke test, exit 1 on any problem
```

Options: `--role student|prof|admin|anon|new|pending|broken` (home-screen states: `student-idle`, `prof-zero`, `prof-new`), `--all`, `--routes a,b` (query strings allowed),
`--out DIR` (default `/private/tmp/claude-502/s/402026664366/scratchpad/preview/<role>`), `--widths 1440,390`,
`--themes light,dark`, `--accent indigo|teal|forest|amber|rose|slate`, `--route-check`, `--viewport-only`
(default captures the whole scrollable page by growing the viewport up to 6000 px), `--strict` (console warnings fail too),
`--rebuild`, `--no-build`, `--concurrency N`, `--json FILE` (full machine-readable report), `--list`.

Screenshot names: `<route>__<width>__<theme>.png`, with fixture ids replaced by short labels
(`/assignment/<a1>` -> `assignment_a1__1440__light.png`, `/submission/<sub-a1-s1>` = assignment 1, classmate 1).
Ids are printed as `<a1>`, `<c2>`, `<sub-a4-s5>`, `<doubt3>` in the console summary; `fixtures/index.ts` (`IDS`) is the key.

`--route-check` is the smoke test other agents can call: it visits every route of the role at both widths and themes, takes
no screenshots, prints a grouped summary and exits **1** if any page has console errors, uncaught exceptions, failed requests,
overflow, error states or suspicious text (exit 2 = harness problem). Example CI-style use:
`for r in student prof admin; do node scripts/ui-preview/run.mjs --role $r --route-check || exit 1; done`

Debug aid: `PREVIEW_FAIL_VIEWS=v_courses,v_agenda` makes those views answer HTTP 500, to preview/verify error states.
`PREVIEW_NOW=2026-12-27T10:00:00Z` pins "now" for the fixtures (default: the real time, so due dates are always relative).

## Roles and routes

Run `--list` for the exact, current list (fixture ids resolved). The table is `lib/routes.mjs`; the harness warns at start
if a file in `apps/mobile/src/app` has no route entry in any role.

| Role | Routes |
|---|---|
| `student` (Aarav Mehta, 21CS047) | `/`, `/student/home`, `/student/courses`, `/student/agenda`, `/student/community`, `/student/profile`, `/notifications`, `/weekly-recap`, `/doubts` (+ `?course=`, `&assignment=`), `/doubt/new?course=&assignment=`, `/doubt/<open, answered, resolved, anonymous>`, `/course/<c1..c4>`, `/assignment/<a1..a14>` (code draft / code graded / quiz submitted+held / written missing / file submitted / written graded+rubric / file late / written returned / quiz missing / written draft / file excused / quiz missing / file missing / code graded), `/submission/<mine: a2,a3,a5,a6,a7,a8,a14>`, `/regrade/<sub>` (request form, open request), `/regrades`, `/case/<case>`, `/group/<1,2,4,5>`, `/group/<1>/moderation`, `/group/new`, `/does-not-exist` |
| `prof` (Dr. Meera Rao) | `/`, `/prof/home`, `/prof/courses`, `/prof/reviews`, `/prof/community`, `/prof/profile`, `/notifications`, `/weekly-recap`, `/doubts`, `/doubt/<1,2,5,6>`, `/course/<c1..c4>` (class health, gradebook, roster, posts), `/assignment/new?course=`, `/assignment/<a1..a6,a9,a14..a17>` (incl. draft, scheduled), `/submission/<...>` (low / medium / high integrity risk; code, quiz, file, written), `/similarity/<a1,a2,a4>` (+ `?match=`), `/replay/<sub>` (paste burst, normal typing, written), `/case/<diya, aarav>`, `/regrade/<open, accepted, other>`, `/regrades`, groups + moderation |
| `admin` (Kavita Deshmukh) | everything `prof` has, plus `/admin` (overview, pending faculty, institutions, config) |
| `anon` | `/login`, `/auth-callback` (no session) |
| `new` | `/onboarding` (session but no profile: `v_me` is empty) |
| `pending` | `/pending` (professor awaiting approval) |
| `broken` | `/profile-error` (`v_me` answers 500) |

## Fixtures (`fixtures/`)

Typed TypeScript against `apps/mobile/src/types/db.ts` (`Tables` in `world.ts` has one array per view, so a new or changed
view/column breaks `tsc`). Check with `apps/mobile/node_modules/.bin/tsc --noEmit -p scripts/ui-preview` (also run by
`node scripts/ui-preview/run.mjs` implicitly through esbuild, which only strips types).

| File | Content |
|---|---|
| `util.ts` | `NOW`, `at()/ago()`, deterministic `uid(ns, n)`, namespaces |
| `people.ts` | Aarav Mehta + 13 classmates, Dr. Meera Rao, other professors, admin, `meFor(role, theme)` |
| `content.ts` | 4 courses (CS201 indigo, MA101 rose, HIS110 amber, PH105 teal), 17 assignments (every kind and student status, rubrics, tests, quiz questions/keys, starter code, late policies), posts (announcement / note + attachment / schedule), languages |
| `code-samples.ts` | Starter and solution code (Diya and Rohan share near-identical Python; Kabir recursive) |
| `subs.ts` | Submissions for every student x assignment, integrity summaries, similarity matches with character ranges, revisions (paste burst vs steady typing), versions/receipts, code runs and test results |
| `social.ts` | Doubts and replies (open / answered / resolved, anonymous, private), regrades and windows, integrity cases, notifications (student and professor), groups, members (one banned), posts, comments, mod log, reports |
| `world.ts` | Derives all views for a role (assignments, my_submissions vs submissions, gradebook, class health, roster, agenda, stats, progress, admin data) |
| `rpc.ts` | RPC and edge-function answers (`save_draft` returns the submission row, `submit` a receipt, `turnin-code` run/test/submit results, ...) |
| `index.ts` | `IDS` (stable ids used by the routes), `labels` |

Add or change data: edit the arrays in `content.ts` / `subs.ts` / `social.ts` (everything is relative to now, e.g. `due: 2 * D`).
Add a **new view**: add it to `Views` in `db.ts`, then the compiler forces a `v_new_view` entry in `world.ts`.
Add an **RPC** answer: add a handler in `HANDLERS` in `rpc.ts` (unknown RPCs return `null`, like a void function).
Add a **route**: add it to `lib/routes.mjs`. Nothing is persisted: mutations (RPCs) answer plausibly but the lists do not change.

The PostgREST emulator (`lib/postgrest.mjs`) supports `select` (column lists), `eq neq gt gte lt lte in is like ilike cs`
(and `not.`), `or=(...)`, `order` (asc/desc, nullsfirst/last), `limit`, `offset`, `Prefer: count=...` (+ HEAD), and the
single-object `Accept` header. Embedded selects (`a(b)`) are not used by the app and return full rows. A view that the
fixtures do not define answers 404, which the report lists under failed requests.

## Caveats
- The editor (CodeMirror) is a sandboxed iframe: its content is visible in screenshots but it is not scripted.
- Sheets, dialogs and hover states are not opened automatically (only routes are visited).
- Roster/gradebook data for classmates is generated; Aarav's own rows are hand-written per assignment.
- Realtime never connects, so live-update behaviour is not exercised.
