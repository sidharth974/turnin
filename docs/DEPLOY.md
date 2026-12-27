# Deploying Turnin

Turnin shares the Supabase project with Opinion Threads (see `CLAUDE.md`): everything Turnin owns is namespaced (`turnin` schema, `turnin-*` buckets/functions/cron). Nothing here touches Opinion Threads objects. Run the scripts in your own terminal; keys and the DB password are passed as environment variables and never committed or pasted into chat.

## 1. Database
1. Get the Postgres connection string (Supabase dashboard -> Connect -> Session pooler or direct) and keep it in your shell only:
   `export TURNIN_DB_URL='postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres'`
2. Check extensions `pg_cron` and `pg_net` are enabled (Database -> Extensions; Opinion Threads already uses them).
3. Apply: `scripts/apply-migrations.sh` (timestamped `turnin_*` files, tracked in `turnin.schema_migrations`; reruns skip applied ones; do **not** use `supabase db push`, it would see the other repo's history as drift). Try `scripts/apply-migrations.sh --dry-run` first.
4. Settings -> API -> **Exposed schemas**: confirm `turnin` is listed (the migration appends it when the role allows). Never expose `turnin_private`.
5. The existing `auth.users` signup trigger creates an Opinion Threads profile for every new user. Turnin does not depend on it (its own `turnin.profiles` is created at onboarding); check it still behaves for new sign-ups.
6. Owner/admin: `scripts/set-owner.sh you@college.edu` (the owner must sign in with that verified email).
7. Colleges are optional. Students are genuine because a professor puts their email or phone on a class roster (they join automatically on sign-in, with any email domain). A professor on an unknown domain (independent tutor) is allowed but stays `pending` until you approve them in the Admin screen; set `professor_signup` to `open` in `turnin.app_config` to skip approval. Registered colleges (`scripts/add-institution.sh "My College" college.edu [auto-approve-faculty]`) additionally give their professors automatic approval and group students by institution.
8. Scheduler: `scripts/setup-scheduler.sh` stores `functions_url` and the cron secret (generated and shown once if you do not pass `TURNIN_CRON_SECRET`). The pg_cron job `turnin-tick` runs every minute.

## 2. Code runner (a dedicated VM)
Untrusted student code runs here, so use a small dedicated VM with nothing else on it (rootless Docker or gVisor is better still; see `docs/RUNNER.md`).
1. Copy `services/runner` to the VM (or clone the repo) and run `bash services/runner/scripts/setup-vm.sh`. It installs Docker, creates `.env` with a fresh `RUNNER_SECRET` (printed once), pulls the language images and starts the service.
2. Put TLS in front of port 8080 (Caddy, nginx or a Cloudflare Tunnel) and note the public `https://` URL.
3. Only Python, Node and C/C++ images were exercised in tests; run `npm test` in `services/runner` on the VM (integration tests need Docker) and try one program per language you intend to offer, or disable languages you do not need in `turnin.languages`.

## 3. Edge functions
```
npx supabase login
TURNIN_RUNNER_URL=https://runner.example.com TURNIN_RUNNER_SECRET=<runner secret> \
TURNIN_CRON_SECRET=<same value setup-scheduler stored> [EXPO_ACCESS_TOKEN=<expo token>] \
  scripts/deploy-functions.sh
```
Deploys `turnin-finalize turnin-code turnin-similarity turnin-push turnin-delete-account` with `--no-verify-jwt` (they authenticate in code; cron callers use `x-cron-secret`). See `docs/FUNCTIONS.md`.

## 4. Sign-in (Auth settings of the shared project)
- Google and Apple are already enabled for Opinion Threads; Turnin reuses them. Add redirect URLs: `turnin://auth-callback`, your dev-client URL, and `https://<web app origin>/auth-callback`. Apple: add `com.turnin.app` to "Authorized Client IDs".
- Email codes: put `{{ .Token }}` in the Magic Link / Confirm signup email templates (the app signs in with a 6 digit code). Note the templates are shared with Opinion Threads: include text that works for both.
- Phone codes (roster matching by phone): Authentication -> Providers -> Phone, with an SMS provider (Twilio, MessageBird, Vonage). Without it students use email.

## 5. Mobile and web app (`apps/mobile`)
1. `apps/mobile/.env.local` holds the public URL + anon key for local dev (already created from the shared project; gitignored). The same public values are in `eas.json` build profiles and the GitHub workflows, like Opinion Threads.
2. Node >= 22.13 is required by Expo SDK 58 (`nvm install 22`).
3. `cd apps/mobile && npx eas-cli init` (writes `extra.eas.projectId`; required for push), then `npx eas-cli build --profile preview --platform android` for an installable APK; iOS/Apple sign-in needs a development or production build.
4. Updates: add `EXPO_TOKEN` as a repo secret (`gh secret set EXPO_TOKEN`); pushes to `main` that touch `apps/mobile/` run `.github/workflows/mobile-update.yml` (EAS Update on the `preview` channel). Native changes need a new build and a bumped `version` in `app.json`.
5. Web: `cd apps/mobile && npx expo export -p web` produces `dist/` (static). Host it on any static host (GitHub Pages, Netlify, Cloudflare Pages) and set `SITE_WEB_APP_URL` for the marketing site to that URL.

## 6. Smoke test
Sign in as the owner -> Admin: check the institution -> sign in as a professor with an allowed email -> create a course, add yourself-as-student email on the roster -> create a code assignment with two tests -> sign in as that student on a second account (auto-added to the course) -> open the assignment, try pasting (blocked and logged), run, submit -> as the professor open the submission (Integrity panel, similarity run) -> post a doubt, answer it, publish a grade, request a regrade.

## Marketing site (GitHub Pages)

The public website is built from `docs/src/` by `scripts/build-site.mjs` (Node 20, esbuild, no framework). Pages, shared partials (`docs/src/partials`), reusable animated scenes (`docs/src/scenes`), CSS (`docs/src/css`) and the scene JavaScript modules (`docs/src/js`) are bundled into `docs/*.html`, `docs/style.css`, `docs/site.js`, `docs/assets/**`, `sitemap.xml`, `robots.txt` and `site.webmanifest`. Fonts (Inter, Fraunces, JetBrains Mono) are copied from npm packages and self-hosted; OG images, favicons and touch icons are generated at build time.

### Commands (repo root)
```
npm install
npm run site:build     # build everything into docs/
npm run site:serve     # build, then serve docs/ on http://localhost:4173
node scripts/check-site.mjs   # link / asset / fragment / HTML / SEO checker (must pass; also run in CI)
```

### Configure before publishing
Edit `site.config.json` (or set the env vars, which win): `baseUrl` / `SITE_BASE_URL` (canonical URLs, sitemap, OG tags), `contactEmail` / `SITE_CONTACT_EMAIL` (the `{{CONTACT_EMAIL}}` variable used by the privacy page, terms and footer), `webAppUrl` / `SITE_WEB_APP_URL`, `repo` / `SITE_REPO` (`owner/name`, used for the GitHub Releases APK link) and `operatorName`. The defaults are placeholders on `example.invalid` or `OWNER`; the build warns while they remain and fails if `SITE_STRICT=1`.

### Publish
1. Repo Settings > Pages > Source: **GitHub Actions**.
2. Optional repository variables (Settings > Secrets and variables > Actions > Variables): `SITE_BASE_URL` (defaults to the Pages URL), `SITE_CONTACT_EMAIL`, `SITE_WEB_APP_URL`, `SITE_STRICT=1` (fail the build on placeholders).
3. Push to `main`. `.github/workflows/site.yml` runs when `docs/src/**`, the build/check scripts, `site.config.json` or `package*.json` change: it builds, runs `check-site`, and deploys with `actions/deploy-pages`. It can also be started manually (workflow_dispatch).
4. Custom domain: add it under Settings > Pages, then set `SITE_BASE_URL` to `https://your.domain`. For a project page without a custom domain `baseUrl` includes the repository path (e.g. `https://owner.github.io/turnin`); the 404 page then uses that path as its `<base>`.
5. Before launch, review `docs/src/privacy.html` and `docs/src/terms.html` with the person or institution that operates the service (retention periods, governing law, grievance contact) and edit them if your deployment differs.
