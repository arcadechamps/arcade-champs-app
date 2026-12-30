#!/usr/bin/env bash
# Mobile migration runner (owner: Hamza). Applies backend/db/migrations/*.sql to the `mobile` schema only.
#
#   DATABASE_URL=postgresql://... backend/db/migrate.sh            apply pending migrations
#   DATABASE_URL=postgresql://... backend/db/migrate.sh --status   list applied and pending files
#
# Safety, in order:
#   1. guard.js refuses any file that touches objects outside the mobile schema;
#   2. history is kept in mobile.schema_version (never in supabase_migrations, which belongs to the website);
#   3. an applied file that was edited afterwards stops the run (checksum mismatch);
#   4. each file runs in one transaction that also checks the fingerprint of everything outside the mobile
#      schema before commit; if anything outside changed, the whole file is rolled back.
# Never put DATABASE_URL in the repo. Use the direct or session-pooler connection string, not the transaction pooler.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
mig_dir="$here/migrations"
mode="${1:-apply}"

: "${DATABASE_URL:?Set DATABASE_URL (not committed anywhere)}"
command -v psql >/dev/null || { echo "psql not found"; exit 1; }

node "$here/guard.js" "$mig_dir"

psql_q() { PGOPTIONS="-c client_min_messages=warning" psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

psql_q -f "$here/bootstrap.sql" --single-transaction >/dev/null

checksum() { sha256sum "$1" | cut -d' ' -f1; }

pending=0
for file in $(ls "$mig_dir"/*.sql | sort); do
  name="$(basename "$file")"
  version="${name%%_*}"
  sum="$(checksum "$file")"
  applied="$(psql_q -At -c "select checksum from mobile.schema_version where version = '$version'")"
  if [[ -n "$applied" ]]; then
    if [[ "$applied" != "$sum" ]]; then
      echo "STOP: $name was changed after it was applied. Add a new migration instead of editing it."
      exit 1
    fi
    [[ "$mode" == "--status" ]] && echo "applied  $name"
    continue
  fi
  pending=$((pending + 1))
  if [[ "$mode" == "--status" ]]; then
    echo "pending  $name"
    continue
  fi
  before="$(psql_q -At -c "select mobile.outside_fingerprint()")"
  echo "applying $name"
  psql_q --single-transaction \
    -f "$file" \
    -c "insert into mobile.schema_version (version, file, checksum) values ('$version', '$name', '$sum')" \
    -c "select mobile.assert_outside_unchanged('$before')" >/dev/null
  echo "applied  $name"
done

[[ "$mode" == "--status" ]] && echo "$pending pending" || echo "done ($pending applied)"
