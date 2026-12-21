# Backend for the mobile app (owner: Hamza)

Server side of the Arcade Champs app: the `mobile` database schema, Edge Functions named `mobile-*`, the
anti-cheat rules and server-side score reading. Spec FR-100 to FR-105, plan sections 3.6 and 3.7.

## The one rule: the website is never changed

The app shares one Supabase project with the live website (`vppcnlzbpovswfjbdmpm`): one database, one auth,
one storage, one set of Edge Function secrets, one quota. Everything here is additive and isolated.

| Allowed | Not allowed |
|---|---|
| Read website tables (`games`, `contests`, `profiles`) | Change any website table, column, enum, policy, trigger, function, bucket, Edge Function or secret |
| Objects in the `mobile` schema | Writing website tables (only in Phase E, with William's written approval, listed in `db/SHARED_CHANGES.md`) |
| Edge Functions `mobile-*`, secrets `MOBILE_*`, buckets `mobile-*`, cron jobs `mobile_*` | Reusing a name the website uses |

## Commands that must never be run from this repo

These use or rewrite the website's migration history and function set:

- `supabase db push`, `supabase db reset --linked`, `supabase migration repair`, `supabase db pull`
- `supabase functions deploy` without a function name (always name one `mobile-*` function)
- `supabase secrets set --env-file ...` or `supabase secrets unset ...` (set `MOBILE_*` secrets one by one)
- `supabase link` followed by any of the above
- Any SQL editor change outside the `mobile` schema

## Database migrations

- Files: `db/migrations/NNNN_name.sql`. Never edit a file after it is applied; add a new one.
- History: `mobile.schema_version` (not `supabase_migrations`, which the website's tooling owns).
- Guard: `node db/guard.js` refuses any statement that creates, changes or removes something outside the
  `mobile` schema (function and cron bodies included). It runs in the test suite and before every apply.
- Apply: `DATABASE_URL=... backend/db/migrate.sh` (status: `--status`). Use the direct or session-pooler
  connection string; never commit it.
- Each file runs in one transaction together with a fingerprint check of everything outside the `mobile`
  schema. If anything outside changed, the whole file rolls back.
- Design rules for the schema: no foreign keys to website or auth tables (they would change what the
  website's own deletes do); row level security on, no policies; `anon` and `authenticated` have no access;
  only the service role (Edge Functions) reads or writes. The schema is not added to the REST API's exposed
  schemas.

Local check before applying anywhere (Postgres 15 or newer):

```bash
DATABASE_URL=postgresql://postgres@localhost:5432/postgres backend/db/migrate.sh
```

## Edge Functions

`supabase/functions/` (Deno). Only mobile functions live here; `supabase/config.toml` lists only them.

| Function | What it does | Auth |
|---|---|---|
| `mobile-session` | start, heartbeat, upload, recording-url, submit, status (API: `docs/bridge-contract.md` section 9) | player token (verify_jwt on) |
| `mobile-finalize` | finishes sessions whose time is over; called by the `mobile_finalize` cron job every 5 minutes | none needed: it only does work that is already due |

Code: `_shared/handler.ts` (requests), `_shared/finalize.ts` (score read + verdict), `_shared/rules.ts` (rule
engine, pure), `_shared/telemetry.ts` (heartbeat validation, pure), `_shared/score.ts` (n8n call and
normalisation), `_shared/deps.ts` (real database, storage and auth). The database does every timing and
ownership check (`db/migrations/0002_session_functions.sql`), on the server clock, inside one transaction.

Data never goes to website tables. Files go to three private buckets: `mobile-screenshots`,
`mobile-telemetry` (gzip heartbeats, about 1 MB per 10-minute session), `mobile-recordings`.

Secrets (set one at a time with `supabase secrets set NAME=value --project-ref vppcnlzbpovswfjbdmpm`; the
project's secrets are shared with the website, so only names starting with `MOBILE_`):

| Secret | Value |
|---|---|
| `MOBILE_SCORE_READER_URL` | webhook URL of the mobile copy of the n8n score workflow (T-74) |
| `MOBILE_SCORE_READER_SECRET` | random string; the n8n copy refuses calls without it in `x-mobile-secret` |
| `MOBILE_DB_URL` | optional: transaction pooler connection string (port 6543); default is `SUPABASE_DB_URL` |
| `MOBILE_TEST_SESSION_SECONDS` | optional, default 600 |
| `MOBILE_CONTESTS_ENABLED` | leave unset until William approves mobile in real contests |
| `MOBILE_READ_SHOT2` | optional `true`: also read screenshot 2 for the score plausibility rule (doubles n8n calls) |

`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_DB_URL` are provided by Supabase.

## Tests

`backend/test-all.sh` runs the guard, the Deno type check, the SQL tests and the function tests (including a
full session flow against a real local Postgres). Database parts need `TEST_DATABASE_URL` pointing at a local
Postgres 15+; the scripts refuse a Supabase URL.

## Deploying (only with Hamza's go-ahead, step by step)

1. `backend/test-all.sh` passes.
2. Website check: open the website, play a free game, open the admin sessions page. Note what you see.
3. Buckets: `deno run --allow-env --allow-net supabase/scripts/create-buckets.ts --dry-run`, then without `--dry-run`.
4. Database: `DATABASE_URL=... db/migrate.sh --status`, then `db/migrate.sh`. 0003 schedules the
   `mobile_finalize` job, so deploy `mobile-finalize` right after (the job's calls fail harmlessly until then).
5. n8n: duplicate the score workflow for mobile (T-74), add the header check, copy its webhook URL.
6. Secrets: the `MOBILE_*` ones above.
7. Functions, by name, from `backend/`:
   `supabase functions deploy mobile-session --project-ref vppcnlzbpovswfjbdmpm`
   `supabase functions deploy mobile-finalize --project-ref vppcnlzbpovswfjbdmpm`
8. Repeat the website check from step 2. Then one test session from the app.

## Play page

`../play-page/` is deployed as a static site (Cloudflare Pages: root directory `play-page`, no build command,
output `/`). Contract: `../docs/bridge-contract.md`. The CSP in `play-page/_headers` allows only the pinned
EmulatorJS CDN and Supabase storage; if a device test shows a blocked request, widen it for that host only.
