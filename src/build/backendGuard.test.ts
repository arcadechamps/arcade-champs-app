// Traces to: FR-100 groundwork, plan section 3.7, backend/README.md (rule: the website is never changed).
// The guard reads mobile migrations and refuses anything that creates, changes or removes an object
// outside the `mobile` schema, unless the file is approved in backend/db/SHARED_CHANGES.md.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { checkSql } = require('../../backend/db/guard.js');

const ok = (sql: string) => expect(checkSql(sql)).toEqual([]);
const bad = (sql: string) => expect(checkSql(sql).length).toBeGreaterThan(0);

describe('migration guard: allowed inside mobile', () => {
  it.each([
    'create schema if not exists mobile;',
    'create table mobile.sessions (id uuid primary key, game_id uuid not null);',
    'create type mobile.verdict as enum (\'clean\', \'suspected\');',
    'create unique index sessions_one_active on mobile.sessions (user_id) where status = \'active\';',
    'alter table mobile.sessions enable row level security;',
    'revoke all on all tables in schema mobile from anon, authenticated;',
    'alter default privileges in schema mobile revoke all on tables from anon, authenticated;',
    'grant usage on schema mobile to service_role;',
    'create or replace function mobile.touch() returns trigger language plpgsql set search_path = \'\' as $$ begin new.updated_at := now(); return new; end $$;',
    'create trigger rules_touch before update on mobile.rules for each row execute function mobile.touch();',
    'insert into mobile.rules (code) values (\'MIN_INPUTS\');',
    'select g.id from public.games g;',
    'comment on table mobile.sessions is \'mobile only; public.game_sessions untouched\';',
  ])('%s', (sql) => ok(sql));
});

describe('migration guard: refused outside mobile', () => {
  it.each([
    'create table sessions (id uuid);',
    'create table public.x (id uuid);',
    'alter table public.game_sessions add column platform text;',
    'drop policy sessions_update on public.game_sessions;',
    'create policy p on public.wallet_transactions for insert with check (false);',
    'create trigger t before update on public.game_sessions for each row execute function mobile.guard();',
    'create index on public.game_sessions (user_id);',
    'insert into public.contests (title) values (\'test\');',
    'update public.game_sessions set score = 1;',
    'delete from public.anti_cheat_logs;',
    'truncate public.game_sessions;',
    'grant select on public.games to anon;',
    'revoke insert on public.wallet_transactions from authenticated;',
    'alter type public.session_status add value \'mobile\';',
    'create or replace function public.get_global_leaderboard() returns void language sql as $$ select 1 $$;',
    'create extension if not exists pg_trgm;',
    'alter role authenticated set statement_timeout = 0;',
    'select cron.schedule(\'cleanup\', \'*/5 * * * *\', $$select 1$$);',
    'insert into storage.buckets (id, name) values (\'x\', \'x\');',
    'drop schema mobile cascade;',
  ])('%s', (sql) => bad(sql));

  it('allows cron jobs whose name starts with mobile_', () => {
    ok('select cron.schedule(\'mobile_finalize\', \'*/5 * * * *\', $$select mobile.finalize_due()$$);');
  });

  it('ignores public names inside comments and string literals', () => {
    ok("-- alter table public.game_sessions is not touched\ncomment on table mobile.sessions is 'see public.game_sessions';");
  });

  it('refuses a mobile function whose body writes to a website table', () => {
    bad("create function mobile.f() returns void language plpgsql as $$ begin update public.game_sessions set score = 0; end $$;");
  });

  it('does not mistake row locks or upserts in a body for writes elsewhere', () => {
    ok("create function mobile.f() returns void language plpgsql as $$ begin perform 1 from mobile.sessions for update skip locked; perform 1 from mobile.sessions for no key update; insert into mobile.rules (code) values ('X') on conflict (code) do update set mode = 'off'; end $$;");
  });

  it('refuses dynamic SQL in a body, which cannot be checked', () => {
    bad("create function mobile.f() returns void language plpgsql as $fn$ begin execute 'drop table public.games'; end $fn$;");
  });

  it('allows a mobile function that reads website tables and writes mobile ones', () => {
    ok("create function mobile.f() returns void language plpgsql set search_path = '' as $$ begin insert into mobile.sessions (game_id) select id from public.games limit 1; update mobile.sessions set status = 'finalized'; end $$;");
  });

  it('refuses a cron job whose command writes outside mobile', () => {
    bad("select cron.schedule('mobile_x', '0 * * * *', $$delete from public.game_sessions$$);");
  });

  it('reports the offending statement', () => {
    const errors = checkSql('create table mobile.a (id int);\nalter table public.games add column x int;');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/public\.games/);
  });
});

describe('migration guard: the real files', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('node:fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('node:path');
  const dir = path.resolve(__dirname, '../../backend/db/migrations');
  const files: string[] = fs.readdirSync(dir).filter((f: string) => f.endsWith('.sql')).sort();

  it('has numbered migration files', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(f).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
  });

  it.each(files)('%s only touches the mobile schema', (f) => {
    expect(checkSql(fs.readFileSync(path.join(dir, f), 'utf8'))).toEqual([]);
  });

  it('bootstrap.sql only touches the mobile schema', () => {
    expect(checkSql(fs.readFileSync(path.resolve(dir, '../bootstrap.sql'), 'utf8'))).toEqual([]);
  });
});
