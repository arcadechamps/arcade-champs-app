-- 0001_mobile_schema.sql · owner: Hamza · spec FR-100 to FR-105 (groundwork), plan section 3.7
--
-- Creates the `mobile` schema for the app's server-owned sessions in the shared Supabase project.
-- Rules for this file and every later one (checked by backend/db/guard.js):
--   * create, change or remove objects in the mobile schema only; website objects are read, never changed;
--   * no foreign keys to public.* or auth.* tables: a foreign key would change what the website can do
--     (a RESTRICT key would block deleting a game; a CASCADE key runs our code inside the website's deletes).
--     Ids are stored as plain uuids and checked by the Edge Functions; orphans are cleaned up by a job;
--   * the schema is not exposed through the REST API, row level security is on with no policies, and anon and
--     authenticated have no privileges: only the service role (Edge Functions) reads or writes it.

create schema if not exists mobile;
comment on schema mobile is 'Arcade Champs mobile app (server-owned sessions, anti-cheat). Owner: Hamza. Website objects are never changed from here.';

revoke all on schema mobile from public;
revoke all on schema mobile from anon, authenticated;
grant usage on schema mobile to service_role;
alter default privileges in schema mobile revoke all on tables from public, anon, authenticated;
alter default privileges in schema mobile revoke all on sequences from public, anon, authenticated;
alter default privileges in schema mobile revoke all on functions from public, anon, authenticated;
alter default privileges in schema mobile grant all on tables to service_role;
alter default privileges in schema mobile grant all on sequences to service_role;
alter default privileges in schema mobile grant execute on functions to service_role;

-- ---------------------------------------------------------------- types
create type mobile.session_mode as enum ('practice', 'test', 'contest');
create type mobile.session_status as enum ('active', 'submitted', 'finalized', 'abandoned');
-- Same labels as public.cheat_status, so a published verdict maps one to one (Phase E).
create type mobile.verdict as enum ('clean', 'suspected', 'confirmed');
create type mobile.rule_mode as enum ('off', 'shadow', 'flag', 'reject');
create type mobile.platform as enum ('android', 'ios');
create type mobile.page_version_status as enum ('current', 'allowed', 'retired');

-- ---------------------------------------------------------------- helpers
create or replace function mobile.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- ---------------------------------------------------------------- sessions
create table mobile.sessions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null,                       -- auth.users.id (no foreign key, see header)
  game_id              uuid not null,                       -- public.games.id
  game_slug            text not null check (length(game_slug) between 1 and 100),
  contest_id           uuid,                                -- public.contests.id, null for practice and test
  mode                 mobile.session_mode not null,
  platform             mobile.platform not null,
  app_version          text not null check (length(app_version) between 1 and 32),
  page_version         text check (length(page_version) <= 32),
  duration_seconds     integer not null check (duration_seconds between 30 and 3600),
  nonce_hash           text not null check (length(nonce_hash) = 64),   -- sha256 hex of the one-time nonce
  status               mobile.session_status not null default 'active',
  created_at           timestamptz not null default now(),
  play_started_at      timestamptz,
  deadline_at          timestamptz,
  submitted_at         timestamptz,
  finalized_at         timestamptz,
  updated_at           timestamptz not null default now(),
  score                bigint check (score >= 0),
  score_source         text check (score_source in ('reader', 'admin')),
  score_raw            text check (length(score_raw) <= 2000),
  verdict              mobile.verdict,
  eligible             boolean,                             -- false when a reject-mode rule failed (no score counts)
  verdict_reasons      text[] not null default '{}',
  rule_results         jsonb not null default '{}'::jsonb,
  integrity            jsonb not null default '{}'::jsonb,
  telemetry_summary    jsonb not null default '{}'::jsonb,
  review_decision      text check (review_decision in ('approved', 'rejected')),
  reviewed_by          uuid,
  reviewed_at          timestamptz,
  review_note          text check (length(review_note) <= 2000),
  published_session_id text,                                -- public.game_sessions.session_id once published (Phase E)
  finalize_claimed_at  timestamptz,                         -- set while a finalizer works on the row
  finalize_attempts    smallint not null default 0,
  constraint sessions_contest_mode check ((mode = 'contest') = (contest_id is not null)),
  constraint sessions_deadline_after_start check (deadline_at is null or play_started_at is null or deadline_at > play_started_at),
  constraint sessions_score_source check ((score is null) = (score_source is null)),
  constraint sessions_review check ((review_decision is null) = (reviewed_at is null))
);
comment on table mobile.sessions is 'One row per mobile play session. All times are server times. Written only by mobile-* Edge Functions.';

-- One active session per user at a time (FR-100).
create unique index sessions_one_active_per_user on mobile.sessions (user_id) where status = 'active';
create index sessions_user_created on mobile.sessions (user_id, created_at desc);
create index sessions_due on mobile.sessions (deadline_at) where status in ('active', 'submitted');
create index sessions_review_queue on mobile.sessions (created_at desc) where verdict is not null and review_decision is null;
create index sessions_contest on mobile.sessions (contest_id, score desc) where contest_id is not null;

create trigger sessions_touch before update on mobile.sessions
  for each row execute function mobile.touch_updated_at();

-- ---------------------------------------------------------------- uploads (screenshots, recordings)
create table mobile.session_uploads (
  session_id   uuid not null references mobile.sessions (id) on delete cascade,
  kind         text not null check (kind in ('screenshot', 'recording')),
  idx          smallint not null check (idx between 0 and 3),       -- screenshot 1..3, recording 0
  storage_path text not null check (length(storage_path) <= 300),
  bytes        integer not null check (bytes > 0),
  received_at  timestamptz not null default now(),
  primary key (session_id, kind, idx)
);
comment on table mobile.session_uploads is 'Each screenshot index and the recording are accepted once (FR-102). Files live in mobile-* buckets.';

-- ---------------------------------------------------------------- telemetry (raw batches live in storage)
create table mobile.telemetry_chunks (
  session_id   uuid not null references mobile.sessions (id) on delete cascade,
  seq          integer not null check (seq between 0 and 10000),
  received_at  timestamptz not null default now(),             -- server time stamp (FR-101)
  storage_path text not null check (length(storage_path) <= 300),
  bytes        integer not null check (bytes between 1 and 65536),
  summary      jsonb not null default '{}'::jsonb,
  primary key (session_id, seq)
);
comment on table mobile.telemetry_chunks is 'One row per heartbeat. The gzip batch is in the mobile-telemetry bucket; only counts are kept here to keep load off the shared database.';

-- ---------------------------------------------------------------- rules (FR-104)
create table mobile.rules (
  id         bigint generated always as identity primary key,
  code       text not null check (code ~ '^[A-Z0-9_]{2,40}$'),
  platform   mobile.platform,                                   -- null = every platform
  game_id    uuid,                                              -- null = every game
  threshold  jsonb not null default '{}'::jsonb,
  mode       mobile.rule_mode not null default 'shadow',
  notes      text check (length(notes) <= 1000),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create unique index rules_scope on mobile.rules (code, platform, game_id) nulls not distinct;
comment on table mobile.rules is 'Anti-cheat rule thresholds and modes. The most specific row (game, then platform, then default) wins. New rules start in shadow.';

create table mobile.rule_changes (
  id         bigint generated always as identity primary key,
  rule_id    bigint not null,
  changed_at timestamptz not null default now(),
  changed_by uuid,
  before     jsonb,
  after      jsonb
);

create or replace function mobile.log_rule_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into mobile.rule_changes (rule_id, changed_by, before, after)
  values (
    coalesce(new.id, old.id),
    coalesce(new.updated_by, old.updated_by),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end
$$;

create trigger rules_touch before update on mobile.rules
  for each row execute function mobile.touch_updated_at();
create trigger rules_audit after insert or update or delete on mobile.rules
  for each row execute function mobile.log_rule_change();

-- ---------------------------------------------------------------- play page versions (rule PAGE_VERSION)
create table mobile.page_versions (
  version  text primary key check (version ~ '^play-[0-9]+\.[0-9]+\.[0-9]+$'),
  status   mobile.page_version_status not null default 'allowed',
  added_at timestamptz not null default now()
);
insert into mobile.page_versions (version, status) values ('play-1.0.0', 'retired'), ('play-1.0.1', 'current');

-- ---------------------------------------------------------------- initial rules
-- Thresholds start from the website engine's defaults (useAntiCheat.ts DEFAULT_CONFIG) and are tuned per
-- platform from shadow data (plan Phase C). Only server-side facts start above shadow.
insert into mobile.rules (code, threshold, mode, notes) values
  ('SESSION_TIMING',            '{"loadAllowanceSeconds": 60, "graceSeconds": 30, "uploadGraceSeconds": 90, "finalShotEarlySeconds": 20, "minHeartbeatGapMs": 2000, "maxHeartbeats": 400}', 'off', 'Timing constants used by the functions, not a check.'),
  ('NO_SESSION',                '{}',                                                'reject', 'Request without a valid session and nonce.'),
  ('LATE_OR_MISSING_FINAL_SHOT','{}',                                                                              'reject', 'Screenshot 3 missing or outside the server window: no score.'),
  ('PLAY_OVER_DEADLINE',        '{"graceSeconds": 30}',                              'flag',   'Input or heartbeats after the deadline plus grace.'),
  ('MIN_INPUTS',                '{"min": 10}',                                       'shadow', 'Press count below the minimum (web default 10).'),
  ('MAX_APS',                   '{"max": 30, "windowMs": 1000}',                     'shadow', 'Presses per second (web default 30). Touch values to be tuned.'),
  ('BURST',                     '{"max": 50, "windowMs": 2000}',                     'shadow', 'Burst size (web default 50).'),
  ('AFK',                       '{"maxIdleMs": 15000}',                              'shadow', 'No input while the score rises (web default 15 s).'),
  ('FOCUS_LOSS',                '{"maxCount": 5, "maxHiddenMs": 30000}',             'shadow', 'App in background. Policy pending William (decision 2).'),
  ('SPEED_ANOMALY',             '{"minRatio": 0.85, "maxRatio": 1.15, "minRafPerSecond": 45}', 'shadow', 'Emulator frames vs animation-frame ticks.'),
  ('SPEED_RESET',               '{"max": 0}',                                        'shadow', 'Watchdog had to switch fast forward or slow motion off.'),
  ('BLOCKED_HOTKEY',            '{}',                                                'shadow', 'Count only; never flags on its own.'),
  ('SCORE_IMPLAUSIBLE',         '{}',                                                'shadow', 'Final below screenshot 2, or rise per second above the game limit.'),
  ('PAGE_VERSION',              '{}',                                                'flag',   'Play page version not current or allowed.');

-- ---------------------------------------------------------------- access
alter table mobile.sessions         enable row level security;
alter table mobile.session_uploads  enable row level security;
alter table mobile.telemetry_chunks enable row level security;
alter table mobile.rules            enable row level security;
alter table mobile.rule_changes     enable row level security;
alter table mobile.page_versions    enable row level security;

revoke all on all tables in schema mobile from public, anon, authenticated;
revoke all on all sequences in schema mobile from public, anon, authenticated;
revoke all on all functions in schema mobile from public, anon, authenticated;
grant all on all tables in schema mobile to service_role;
grant all on all sequences in schema mobile to service_role;
grant execute on all functions in schema mobile to service_role;
