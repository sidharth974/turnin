#!/usr/bin/env bash
# Runs the Turnin SQL regression suite against a throwaway local Postgres (supabase/postgres image).
#   supabase/tests/run.sh            start (or reuse) container turnin-pg-test, reset turnin schemas, apply migrations, run tests
#   KEEP=1 supabase/tests/run.sh     leave the container running afterwards
#   TURNIN_TEST_DB_URL=postgres://... supabase/tests/run.sh   use an existing THROWAWAY database instead of docker
# NEVER point TURNIN_TEST_DB_URL at a real project: the script drops schemas turnin / turnin_private.
set -uo pipefail
cd "$(dirname "$0")/../.."
NAME=${TURNIN_TEST_CONTAINER:-turnin-pg-test}
PORT=${TURNIN_TEST_PORT:-54329}
IMAGE=${TURNIN_TEST_IMAGE:-supabase/postgres:15.8.1.085}

if [ -n "${TURNIN_TEST_DB_URL:-}" ]; then
  psqlc() { psql "$TURNIN_TEST_DB_URL" -v ON_ERROR_STOP=1 -q "$@"; }
else
  if ! docker ps --format '{{.Names}}' | grep -qx "$NAME"; then
    if docker ps -a --format '{{.Names}}' | grep -qx "$NAME"; then docker start "$NAME" >/dev/null
    else docker run -d --name "$NAME" -p "$PORT:5432" -e POSTGRES_PASSWORD=postgres "$IMAGE" >/dev/null; fi
  fi
  for i in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres -q 2>/dev/null && break; sleep 1; done
  sleep 2
  psqlc() { docker exec -i "$NAME" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
fi

echo "== reset"
psqlc <<'SQL' >/dev/null 2>&1
do $$ begin
  if to_regclass('cron.job') is not null then perform cron.unschedule(jobname) from cron.job where jobname like 'turnin-%'; end if;
end $$;
drop schema if exists tt cascade;
drop schema if exists turnin cascade;
drop schema if exists turnin_private cascade;
do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'turnin\_%' loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;
delete from storage.objects where bucket_id like 'turnin-%';
delete from storage.buckets where id like 'turnin-%';
delete from auth.users where email like '%@tt.test';
SQL

echo "== bootstrap + migrations"
if [ -n "${TURNIN_TEST_DB_URL:-}" ]; then psqlc -f - < supabase/tests/bootstrap.sql || exit 1
else docker exec -i -e PGPASSWORD=postgres "$NAME" psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q -f - < supabase/tests/bootstrap.sql || exit 1; fi
for f in supabase/migrations/*_turnin_*.sql; do
  echo "   $(basename "$f")"
  psqlc -f - < "$f" 2>&1 | grep -v '^NOTICE\|^$' ; [ "${PIPESTATUS[0]}" -eq 0 ] || { echo "MIGRATION FAILED: $f"; exit 1; }
done
echo "   (re-applying every migration to prove idempotency)"
for f in supabase/migrations/*_turnin_*.sql; do
  psqlc -f - < "$f" >/dev/null 2>&1 || { echo "RE-APPLY FAILED: $f"; exit 1; }
done
psqlc -f - < supabase/tests/helpers.sql || exit 1

pass=0; fail=0; failed=()
for t in supabase/tests/[0-9]*.sql; do
  out=$(psqlc -f - < "$t" 2>&1); rc=$?
  n=$(printf '%s\n' "$out" | grep -c 'ok - ')
  if [ $rc -eq 0 ]; then echo "PASS $(basename "$t") ($n checks)"; pass=$((pass+n))
  else echo "FAIL $(basename "$t") ($n checks passed before failure)"; printf '%s\n' "$out" | grep -v 'ok - ' | tail -15; fail=$((fail+1)); failed+=("$t"); pass=$((pass+n)); fi
done
echo "== summary: $pass checks passed, $fail file(s) failed"
[ -z "${KEEP:-}" ] || true
[ "$fail" -eq 0 ] || { printf 'failed: %s\n' "${failed[@]}"; exit 1; }
