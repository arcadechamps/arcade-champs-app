-- bootstrap.sql · owner: Hamza · run by backend/db/migrate.sh before every migration run (idempotent)
-- Our own migration history (never supabase_migrations.schema_migrations, which belongs to the website's tooling)
-- and a fingerprint of everything outside the mobile schema, used to prove a migration changed nothing else.

create schema if not exists mobile;
revoke all on schema mobile from public;

create table if not exists mobile.schema_version (
  version    text primary key check (version ~ '^[0-9]{4}$'),
  file       text not null,
  checksum   text not null check (length(checksum) = 64),
  applied_at timestamptz not null default now(),
  applied_by text not null default current_user
);
alter table mobile.schema_version enable row level security;
revoke all on mobile.schema_version from public;

-- md5 over the catalog definition of every schema except mobile and the system ones: tables, columns, row level
-- security, privileges, policies, triggers, functions, enum labels and default privileges. Rows are not compared:
-- cron jobs are rows in cron.job, which is why the guard only lets migrations schedule jobs named mobile_*.
create or replace function mobile.outside_fingerprint() returns text
language sql
stable
set search_path = ''
as $$
  with ns as (
    select oid, nspname, nspacl::text as acl from pg_catalog.pg_namespace
    where nspname <> 'mobile' and nspname not like 'pg\_%' and nspname <> 'information_schema'
  ),
  parts as (
    select 'n:' || nspname || ':' || coalesce(acl, '') as p from ns
    union all
    select 'c:' || ns.nspname || '.' || c.relname || ':' || c.relkind::text || ':' || c.relrowsecurity::text || ':' || coalesce(c.relacl::text, '')
      from pg_catalog.pg_class c join ns on ns.oid = c.relnamespace
    union all
    select 'a:' || ns.nspname || '.' || c.relname || '.' || a.attname || ':' || a.atttypid::text || ':' || a.attnotnull::text || ':' || coalesce(a.attacl::text, '')
      from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid join ns on ns.oid = c.relnamespace
      where a.attnum > 0 and not a.attisdropped
    union all
    select 'p:' || ns.nspname || '.' || c.relname || '.' || pol.polname || ':' || pol.polcmd::text || ':' ||
           coalesce(pg_catalog.pg_get_expr(pol.polqual, pol.polrelid), '') || ':' || coalesce(pg_catalog.pg_get_expr(pol.polwithcheck, pol.polrelid), '')
      from pg_catalog.pg_policy pol join pg_catalog.pg_class c on c.oid = pol.polrelid join ns on ns.oid = c.relnamespace
    union all
    select 't:' || ns.nspname || '.' || c.relname || '.' || t.tgname || ':' || t.tgfoid::regprocedure::text || ':' || t.tgenabled::text
      from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid = t.tgrelid join ns on ns.oid = c.relnamespace
      where not t.tgisinternal
    union all
    select 'f:' || ns.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || '):' ||
           md5(coalesce(p.prosrc, '')) || ':' || p.prosecdef::text || ':' || coalesce(p.proacl::text, '')
      from pg_catalog.pg_proc p join ns on ns.oid = p.pronamespace
    union all
    select 'e:' || ns.nspname || '.' || ty.typname || ':' || e.enumlabel
      from pg_catalog.pg_enum e join pg_catalog.pg_type ty on ty.oid = e.enumtypid join ns on ns.oid = ty.typnamespace
    union all
    select 'd:' || coalesce(d.defaclnamespace::text, '0') || ':' || d.defaclrole::text || ':' || d.defaclobjtype::text || ':' || d.defaclacl::text
      from pg_catalog.pg_default_acl d
      where d.defaclnamespace = 0 or d.defaclnamespace in (select oid from ns)
  )
  select md5(string_agg(p, E'\n' order by p)) from parts
$$;

create or replace function mobile.assert_outside_unchanged(expected text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if mobile.outside_fingerprint() is distinct from expected then
    raise exception 'mobile migration changed objects outside the mobile schema; transaction rolled back';
  end if;
end
$$;

revoke all on function mobile.outside_fingerprint() from public;
revoke all on function mobile.assert_outside_unchanged(text) from public;
