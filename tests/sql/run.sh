#!/bin/bash
# Spins up a throwaway Postgres 16, loads a Supabase stand-in, applies schema.sql twice (idempotency), runs RLS tests.
set -euo pipefail
BIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1); DIR=$(mktemp -d); PORT=${PGTEST_PORT:-55432}
cd "$(dirname "$0")/../.."
if [ "$(id -u)" = 0 ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; else RUN=""; fi
$RUN $BIN/initdb -D "$DIR" -U postgres -A trust >/dev/null
$RUN $BIN/pg_ctl -D "$DIR" -o "-p $PORT -k /tmp" -l "$DIR/log" start >/dev/null
trap '$RUN $BIN/pg_ctl -D "$DIR" stop -m immediate >/dev/null; rm -rf "$DIR"' EXIT
P="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c 'create database t' >/dev/null
$P -d t -f tests/sql/stub.sql >/dev/null
$P -d t -f supabase/schema.sql >/dev/null 2>&1 || { $P -d t -f supabase/schema.sql; exit 1; }
$P -d t -f supabase/schema.sql >/dev/null 2>&1 || { echo "schema not idempotent"; $P -d t -f supabase/schema.sql; exit 1; }
$P -d t -f tests/sql/rls.test.sql
