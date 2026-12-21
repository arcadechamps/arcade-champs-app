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

## Applying to the shared project

Only after Hamza's go-ahead for that specific migration. Steps:

1. `npm test` (guard tests) and a local run of `migrate.sh` pass.
2. Note the website check: open the website, play a free game, open the admin sessions page.
3. Run `migrate.sh` against the project.
4. Repeat the website check.

## Play page

`../play-page/` is deployed as a static site (Cloudflare Pages: root directory `play-page`, no build command,
output `/`). Contract: `../docs/bridge-contract.md`. The CSP in `play-page/_headers` allows only the pinned
EmulatorJS CDN and Supabase storage; if a device test shows a blocked request, widen it for that host only.
