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
q -o /dev/null -f tests/security.test.sql 2>&1 | sed 's/^.*NOTICE:  //'
