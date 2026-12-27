#!/usr/bin/env bash
# Apply the turnin_* migrations to the real Supabase project with psql.
#   TURNIN_DB_URL='postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres' scripts/apply-migrations.sh
#   scripts/apply-migrations.sh --dry-run     list what would be applied
# - Uses ONLY psql + TURNIN_DB_URL (no keys in the repo; the URL carries the DB password and stays in your shell).
# - Applied files are recorded in turnin.schema_migrations, so reruns skip them. Each file runs in one transaction.
# - Never uses `supabase db push`: the project's migration history is shared with Opinion Threads.
set -euo pipefail

if [ -z "${TURNIN_DB_URL:-}" ]; then
  echo "TURNIN_DB_URL is not set. Export the database connection string (Settings -> Database -> Connection string, URI) and retry." >&2
  exit 2
fi
command -v psql >/dev/null 2>&1 || { echo "psql not found in PATH" >&2; exit 2; }

DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
cd "$(dirname "$0")/.."
PSQL=(psql "$TURNIN_DB_URL" -v ON_ERROR_STOP=1 -q -X)

host=$(printf '%s' "$TURNIN_DB_URL" | sed -E 's#^[a-z]+://([^@]*@)?([^/:?]+).*#\2#')
echo "target host: $host"

"${PSQL[@]}" -c "create schema if not exists turnin;
create table if not exists turnin.schema_migrations (name text primary key, applied_at timestamptz not null default now());
alter table turnin.schema_migrations enable row level security;" >/dev/null

applied=0; skipped=0
for f in supabase/migrations/*_turnin_*.sql; do
  name=$(basename "$f" .sql)
  done_already=$("${PSQL[@]}" -At -c "select 1 from turnin.schema_migrations where name = '$name'")
  if [ "$done_already" = "1" ]; then echo "skip   $name"; skipped=$((skipped+1)); continue; fi
  if [ "$DRY" = "1" ]; then echo "would apply $name"; continue; fi
  echo "apply  $name"
  { cat "$f"; printf "\ninsert into turnin.schema_migrations (name) values ('%s');\n" "$name"; } | "${PSQL[@]}" -1 -f -
  applied=$((applied+1))
done
echo "done: $applied applied, $skipped skipped"
