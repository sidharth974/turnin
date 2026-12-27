#!/usr/bin/env bash
# Point the Turnin scheduler (pg_cron -> pg_net -> edge functions) at your project and store the shared cron secret.
# Usage: TURNIN_DB_URL=... [TURNIN_CRON_SECRET=<random>] scripts/setup-scheduler.sh
# If TURNIN_CRON_SECRET is not set a strong one is generated, stored, and printed ONCE so you can pass the same value to
# scripts/deploy-functions.sh (it must match the function secret TURNIN_CRON_SECRET). Safe to re-run.
set -euo pipefail
. "$(dirname "$0")/_lib.sh"; need_db
ref="$(project_ref)"
secret="${TURNIN_CRON_SECRET:-}"
generated=0
if [ -z "$secret" ]; then secret="$(openssl rand -hex 32)"; generated=1; fi
psql "$TURNIN_DB_URL" -v ON_ERROR_STOP=1 -v url="https://${ref}.supabase.co/functions/v1" -v secret="$secret" <<'SQL'
insert into turnin.app_config (key, value) values ('functions_url', to_jsonb(:'url'::text))
on conflict (key) do update set value = excluded.value;
insert into turnin_private.secrets (key, value) values ('cron_secret', :'secret')
on conflict (key) do update set value = excluded.value;
select 'scheduler configured' as result;
SQL
if [ "$generated" = 1 ]; then
  echo
  echo "Generated TURNIN_CRON_SECRET (shown once, keep it in your password manager):"
  echo "  $secret"
  echo "Next: TURNIN_CRON_SECRET=<that value> TURNIN_RUNNER_URL=... TURNIN_RUNNER_SECRET=... scripts/deploy-functions.sh"
fi
