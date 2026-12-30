#!/usr/bin/env bash
# Applies every migration to an empty PostgreSQL database, twice, then runs the security tests.
# Usage: PGURL=postgres://user:pass@host:5432/dbname supabase/tests/run.sh   (the database must be empty and disposable)
set -euo pipefail
: "${PGURL:?Set PGURL to an empty, disposable database}"
cd "$(dirname "$0")/.."
q() { psql "$PGURL" -v ON_ERROR_STOP=1 -q "$@"; }
q -f tests/supabase_stubs.sql >/dev/null
for pass in 1 2; do
  for f in migrations/*.sql; do
    # pg_net is provided by the stubs above.
    sed '/create extension if not exists pg_net/d' "$f" | q >/dev/null 2>/tmp/migration.err || { echo "FAILED (pass $pass): $f"; cat /tmp/migration.err; exit 1; }
  done
  echo "migrations applied, pass $pass"
done
missing=$(psql "$PGURL" -Atc "select tablename from pg_tables where schemaname='public' and not rowsecurity")
[ -z "$missing" ] || { echo "Tables without row-level security: $missing"; exit 1; }
# Every table holding personal data must be in the export list or explicitly excluded, and listed columns must exist.
psql "$PGURL" -Atc "select table_name, column_name from information_schema.columns where table_schema='public'" | python3 -c '
import json, sys
cols = {}
for line in sys.stdin:
    t, c = line.strip().split("|"); cols.setdefault(t, set()).add(c)
l = json.load(open("../src/app/dataExportTables.json"))
want = {**l["byEmail"], **{t: [c] for t, c in l["byUserId"].items()}}
bad = [f"{t}.{c} does not exist" for t, cs in want.items() for c in cs if c not in cols.get(t, set())]
personal = [t for t, cs in cols.items() if any("email" in c or c in ("user_id", "author_id") for c in cs)]
bad += [f"{t} is missing from the data export list" for t in personal if t not in want and t not in l["excluded"]]
if bad: sys.exit("\n".join(bad))
print("data export list covers every personal table")
'
q -o /dev/null -f tests/security.test.sql 2>&1 | sed 's/^.*NOTICE:  //'
