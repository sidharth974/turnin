#!/usr/bin/env bash
# Register a college. Usage: TURNIN_DB_URL=... scripts/add-institution.sh "My College" college.edu,mail.college.edu [auto-approve-faculty]
# Email domains are what make a sign-in "known". Optional 3rd arg `auto-approve-faculty` skips admin approval for professors on these domains.
# Faculty can also be pre-approved one by one in the app (Admin -> Institutions).
set -euo pipefail
. "$(dirname "$0")/_lib.sh"; need_db
name="${1:?usage: add-institution.sh <name> <domain[,domain...]> [auto-approve-faculty]}"
domains="${2:?domains required}"
auto=false; [ "${3:-}" = "auto-approve-faculty" ] && auto=true
psql "$TURNIN_DB_URL" -v ON_ERROR_STOP=1 -v name="$name" -v domains="$(printf '%s' "$domains" | tr 'A-Z' 'a-z' | tr -d ' ')" -v auto="$auto" <<'SQL'
insert into turnin.institutions (name, domains, auto_approve_faculty)
values (:'name', string_to_array(:'domains', ','), :'auto'::boolean)
returning id, name, domains, auto_approve_faculty;
SQL
