#!/usr/bin/env bash
# Every backend check in one go (owner: Hamza). Needs Node, Deno 2 and, for the database parts, a LOCAL
# Postgres 15+ in TEST_DATABASE_URL (never a Supabase URL; the scripts refuse one).
#   TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres backend/test-all.sh
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
fn="$root/supabase/functions"

echo "== guard";              node "$root/db/guard.js"
echo "== deno type check";    (cd "$root/supabase" && deno check --config functions/deno.json functions/mobile-session/index.ts functions/mobile-finalize/index.ts scripts/create-buckets.ts functions/tests/*.ts)
if [[ -n "${TEST_DATABASE_URL:-}" ]]; then
  echo "== database";         "$root/db/test.sh"
else
  echo "== database: skipped (set TEST_DATABASE_URL to a local Postgres)"
fi
echo "== function tests";     (cd "$fn" && deno test --config deno.json --allow-env --allow-net --allow-read --allow-sys tests/)
