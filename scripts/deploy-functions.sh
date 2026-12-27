#!/usr/bin/env bash
# Stores the Turnin function secrets and deploys the five edge functions.
# Run once in your own terminal (needs the Supabase CLI logged in: `npx supabase login`).
#
#   TURNIN_RUNNER_URL=https://runner.example.com TURNIN_RUNNER_SECRET=... TURNIN_CRON_SECRET=... \
#     [EXPO_ACCESS_TOKEN=...] scripts/deploy-functions.sh
#
# Secrets are project-wide and shared with Opinion Threads' functions, hence the TURNIN_ prefix. Only functions named turnin-* are touched.
set -euo pipefail
. "$(dirname "$0")/_lib.sh"
REF="$(project_ref)"
cd "$ROOT"
args=()
for k in TURNIN_RUNNER_URL TURNIN_RUNNER_SECRET TURNIN_CRON_SECRET EXPO_ACCESS_TOKEN; do
  [ -n "${!k:-}" ] && args+=("$k=${!k}")
done
if [ ${#args[@]} -gt 0 ]; then npx supabase secrets set --project-ref "$REF" "${args[@]}"; else echo "no secrets given: deploying code only"; fi
npx supabase functions deploy turnin-finalize turnin-code turnin-similarity turnin-push turnin-delete-account --project-ref "$REF" --no-verify-jwt
echo "Done. Smoke test: sign in, upload a file (turnin-finalize), run code (turnin-code) once the runner is up."
