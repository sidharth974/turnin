#!/usr/bin/env bash
# Set or change the Turnin owner/admin. Usage: TURNIN_DB_URL=postgresql://... scripts/set-owner.sh you@college.edu
# The owner must sign in with this email and have it verified. Safe to re-run to hand ownership to someone else.
set -euo pipefail
. "$(dirname "$0")/_lib.sh"; need_db
email="${1:?usage: set-owner.sh <email>}"
psql "$TURNIN_DB_URL" -v ON_ERROR_STOP=1 -v email="$(printf '%s' "$email" | tr 'A-Z' 'a-z')" <<'SQL'
insert into turnin.app_config (key, value) values ('owner_email', to_jsonb(:'email'::text))
on conflict (key) do update set value = excluded.value;
select 'owner set' as result;
SQL
