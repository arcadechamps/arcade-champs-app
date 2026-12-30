#!/usr/bin/env bash
# Runs the SQL tests against a LOCAL Postgres (15+) that has stand-in public.games and public.contests tables.
#   TEST_DATABASE_URL=postgresql://postgres@localhost:5432/postgres backend/db/test.sh
# Refuses to run against a supabase.co host: the tests write fixture rows.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
: "${TEST_DATABASE_URL:?Set TEST_DATABASE_URL to a local database}"
if [[ "$TEST_DATABASE_URL" == *supabase.co* || "$TEST_DATABASE_URL" == *pooler.supabase.com* ]]; then
  echo "Refusing to run tests against Supabase. Use a local database."; exit 1
fi
psql "$TEST_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 <<'SQL'
create table if not exists public.games (id uuid primary key, slug text, core text, rom_path text, is_active boolean);
create table if not exists public.contests (id uuid primary key, status text, session_duration_seconds int, starts_at timestamptz, ends_at timestamptz);
-- Local stand-ins for Supabase's pg_cron and pg_net, so 0003 applies on a plain Postgres.
create schema if not exists cron;
create schema if not exists net;
create table if not exists cron.job (jobname text primary key, schedule text, command text);
create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint
language sql as $f$ insert into cron.job values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command; select 1::bigint $f$;
create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
language sql as $f$ select 1::bigint $f$;
SQL
DATABASE_URL="$TEST_DATABASE_URL" "$here/migrate.sh"
for f in "$here"/tests/*.test.sql; do
  echo "== $(basename "$f")"
  PGOPTIONS="-c client_min_messages=warning" psql "$TEST_DATABASE_URL" -X -q -At -f "$f"
done
