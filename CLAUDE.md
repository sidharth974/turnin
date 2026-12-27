# Turnin

Online assignment submission for colleges (attachments, deadlines, review). Sibling of `../opinion-threads`: same
principles and architecture, different UI and design language (calm, academic, not a copy of Opinion Threads).

## Stack (same as Opinion Threads)
- **Backend:** Supabase: Postgres (RLS, SECURITY DEFINER RPCs, triggers), Auth, Storage (private buckets, signed access), Realtime, `pg_cron` + `pg_net`, Deno Edge Functions.
- **Mobile (`apps/mobile`):** Expo / React Native / TypeScript, Expo Router (typed routes), TanStack Query, supabase-js, lucide icons, custom theme (no UI kit).
- Layout: `apps/mobile/src/{app,components,features,lib,lib/api,providers,theme,types}`, `supabase/{migrations,functions,tests}`, `docs/`, `scripts/`.
- DB types are hand-written in `src/types/db.ts` (keep in sync with migrations).

## Architecture principles
- Clients never write tables directly: only RPCs write; triggers enforce rules (deadlines, state machine, ownership, limits).
- Reads go through views; anything private (identity, grades of others) is enforced in the view/RLS, not the client.
- Files: create upload slot via RPC, upload to returned path, finalize via an Edge Function that validates type/size/content, then attach via RPC.
- Scheduling and reminders with `pg_cron` (`private.tick()` style), pushes via an Edge Function.
- Config in an `app_config` table, not hard-coded. Owner/admin identity set by email in `private.config`.
- Tests: pure-logic jest tests in `src/lib/__tests__`, SQL regression tests in `supabase/tests` (rolled back), typecheck + lint before every commit.

## Design principles (not the same UI)
- Own tokens: light/dark + accent themes, bottom sheets for secondary options, motion primitives (spring press, staggered entry).
- Declutter: one accent element per row, secondary filters in sheets, icon-only for rare actions.

## GitHub principles (same as Opinion Threads)
- Small focused commits on `main`; commit messages end with the `Co-Authored-By` line given by the session.
- GitHub Actions: OTA updates (EAS Update) on push; APK via GitHub Releases (`vX.Y.Z`, one `.apk`, draft first then publish) with an in-app updater.
- Marketing site on GitHub Pages built from `docs/src/*.html` by a script; privacy page included.
- Keep `app.json` version in step with releases; native changes need a new build.

## Shared Supabase project (beta)
Turnin uses the SAME Supabase project as Opinion Threads (ref in `../opinion-threads`; never commit keys). Rules to avoid collisions:
- Everything Turnin owns is namespaced: Postgres schema/prefix `turnin` (tables, views, RPCs, triggers), storage buckets `turnin-*`, cron jobs `turnin-*`, edge functions `turnin-*`, config keys in `app_config` prefixed `turnin_` (or its own table).
- Never alter or drop Opinion Threads objects from this repo; never touch `profiles`, `threads`, `prompts`, `private.tick()` etc.
- Auth users are shared (same Google/Apple login). The existing `auth.users` signup trigger creates an Opinion Threads profile for every new user: Turnin must not depend on it, and its own profile/role table is separate. Check that trigger before the first Turnin signup.
- Migration history is shared: use timestamped `turnin_*` migration names, apply with `psql`/SQL (not a blind `supabase db push`, which would see the other repo's history as drift).
- Env: `apps/mobile/.env.local` (gitignored) holds only the public URL + anon key. DB password / service-role key stay out of the repo and chat.
- When the beta ends, move Turnin to its own project: keep the schema self-contained so a `pg_dump -n turnin` restores cleanly.

## Open items
- Decide features (roles, courses, assignments, submissions, grading, reminders, plagiarism checks, etc.).
- Create Supabase project, GitHub repo, EAS project.
