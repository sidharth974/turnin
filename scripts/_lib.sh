# Shared helpers for the operator scripts (sourced, not executed).
# Resolves the Supabase project ref from SUPABASE_PROJECT_REF or the public URL in apps/mobile/.env.local.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
project_ref() {
  if [ -n "${SUPABASE_PROJECT_REF:-}" ]; then echo "$SUPABASE_PROJECT_REF"; return; fi
  local url; url="$(grep -E '^EXPO_PUBLIC_SUPABASE_URL=' "$ROOT/apps/mobile/.env.local" 2>/dev/null | cut -d= -f2-)"
  [ -n "$url" ] || { echo "set SUPABASE_PROJECT_REF (or create apps/mobile/.env.local)" >&2; return 1; }
  echo "$url" | sed -E 's#https?://([^.]+)\..*#\1#'
}
need_db() { : "${TURNIN_DB_URL:?set TURNIN_DB_URL to the Postgres connection string (never commit it)}"; }
