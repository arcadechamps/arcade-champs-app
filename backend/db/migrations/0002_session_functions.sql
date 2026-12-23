-- 0002_session_functions.sql · owner: Hamza · spec FR-100 to FR-105
--
-- Session state changes as database functions, so every check runs on the server clock and inside one
-- transaction. Called only by the mobile-* Edge Functions (service role, direct connection).
-- Errors are raised as `MOBILE:<CODE>`; the Edge Function maps the code to an HTTP status.
-- Website tables are only read (games, contests).

-- Timing constants (rule SESSION_TIMING, platform and game null).
create or replace function mobile.timing() returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select r.threshold from mobile.rules r where r.code = 'SESSION_TIMING' and r.platform is null and r.game_id is null),
    '{}'::jsonb
  ) || '{}'::jsonb
$$;

create or replace function mobile.timing_seconds(key text, fallback numeric) returns interval
language sql
stable
set search_path = ''
as $$
  select make_interval(secs => coalesce((mobile.timing() ->> key)::numeric, fallback)::double precision)
$$;

-- Loads a session for an action and checks owner and nonce. Locks the row.
create or replace function mobile.session_for(p_session uuid, p_user uuid, p_nonce_hash text) returns mobile.sessions
language plpgsql
set search_path = ''
as $$
declare
  s mobile.sessions;
begin
  select * into s from mobile.sessions where id = p_session for update;
  if not found or s.user_id <> p_user or s.nonce_hash <> p_nonce_hash then
    raise exception 'MOBILE:NO_SESSION';
  end if;
  return s;
end
$$;

-- Cheap pre-check before anything is written to storage: null when the caller may send data for this session.
create or replace function mobile.check_session(p_session uuid, p_user uuid, p_nonce_hash text) returns text
language sql
stable
set search_path = ''
as $$
  select case
    when s.id is null or s.user_id <> p_user or s.nonce_hash <> p_nonce_hash then 'NO_SESSION'
    when s.status <> 'active' then 'SESSION_CLOSED'
    else null
  end
  from (select 1) one
  left join mobile.sessions s on s.id = p_session
$$;

-- Starts a session (FR-100). Returns the new row. Duration comes from the contest for contest mode.
create or replace function mobile.start_session(
  p_user uuid,
  p_game_id uuid,
  p_mode mobile.session_mode,
  p_platform mobile.platform,
  p_app_version text,
  p_page_version text,
  p_nonce_hash text,
  p_duration_seconds integer,
  p_contest_id uuid default null
) returns mobile.sessions
language plpgsql
set search_path = ''
as $$
declare
  v_slug text;
  v_duration integer := p_duration_seconds;
  v_load interval := mobile.timing_seconds('loadAllowanceSeconds', 60);
  v_grace interval := mobile.timing_seconds('uploadGraceSeconds', 90);
  s mobile.sessions;
begin
  if p_mode = 'practice' then
    raise exception 'MOBILE:PRACTICE_IS_LOCAL';
  end if;

  select g.slug into v_slug
  from public.games g
  where g.id = p_game_id and g.is_active and g.core <> 'custom' and g.rom_path is not null;
  if v_slug is null then
    raise exception 'MOBILE:GAME_NOT_PLAYABLE';
  end if;

  if p_mode = 'contest' then
    select c.session_duration_seconds into v_duration
    from public.contests c
    where c.id = p_contest_id and c.status = 'active'
      and (c.starts_at is null or c.starts_at <= now())
      and (c.ends_at is null or c.ends_at > now());
    if v_duration is null then
      raise exception 'MOBILE:CONTEST_NOT_OPEN';
    end if;
  elsif p_contest_id is not null then
    raise exception 'MOBILE:BAD_REQUEST';
  end if;

  -- Close this user's sessions that can no longer be played, so a crash never blocks the next start.
  update mobile.sessions
  set status = 'submitted', submitted_at = coalesce(submitted_at, now())
  where user_id = p_user and status = 'active'
    and ((deadline_at is not null and deadline_at + v_grace < now())
      or (play_started_at is null and created_at + v_load < now()));

  begin
    insert into mobile.sessions (user_id, game_id, game_slug, contest_id, mode, platform, app_version, page_version,
                                 duration_seconds, nonce_hash)
    values (p_user, p_game_id, v_slug, p_contest_id, p_mode, p_platform, p_app_version, p_page_version,
            v_duration, p_nonce_hash)
    returning * into s;
  exception when unique_violation then
    raise exception 'MOBILE:SESSION_ACTIVE';
  end;
  return s;
end
$$;

-- Records one heartbeat (FR-101). Heartbeat 0 marks play start and fixes the deadline.
create or replace function mobile.record_heartbeat(
  p_session uuid,
  p_user uuid,
  p_nonce_hash text,
  p_seq integer,
  p_path text,
  p_bytes integer,
  p_summary jsonb
) returns mobile.sessions
language plpgsql
set search_path = ''
as $$
declare
  s mobile.sessions := mobile.session_for(p_session, p_user, p_nonce_hash);
  v_load interval := mobile.timing_seconds('loadAllowanceSeconds', 60);
  v_grace interval := mobile.timing_seconds('graceSeconds', 30);
  v_gap interval := make_interval(secs => coalesce((mobile.timing() ->> 'minHeartbeatGapMs')::numeric, 2000)::double precision / 1000);
  v_max integer := coalesce((mobile.timing() ->> 'maxHeartbeats')::integer, 400);
begin
  if s.status <> 'active' then
    raise exception 'MOBILE:SESSION_CLOSED';
  end if;
  if p_seq < 0 or p_seq >= v_max then
    raise exception 'MOBILE:BAD_REQUEST';
  end if;
  if exists (select 1 from mobile.telemetry_chunks c where c.session_id = s.id and c.seq = p_seq) then
    raise exception 'MOBILE:DUPLICATE';
  end if;
  if exists (select 1 from mobile.telemetry_chunks c where c.session_id = s.id and c.received_at > now() - v_gap) then
    raise exception 'MOBILE:TOO_FAST';
  end if;

  if p_seq = 0 then
    if s.play_started_at is null then
      update mobile.sessions
      set play_started_at = least(now(), s.created_at + v_load),
          deadline_at = least(now(), s.created_at + v_load) + make_interval(secs => s.duration_seconds)
      where id = s.id
      returning * into s;
    end if;
  elsif s.play_started_at is null then
    raise exception 'MOBILE:NOT_STARTED';
  end if;

  if now() > s.deadline_at + v_grace then
    raise exception 'MOBILE:PAST_DEADLINE';
  end if;

  insert into mobile.telemetry_chunks (session_id, seq, storage_path, bytes, summary)
  values (s.id, p_seq, p_path, p_bytes, coalesce(p_summary, '{}'::jsonb));
  return s;
end
$$;

-- Returns null when an upload is inside its server-time window, otherwise the error code (FR-102).
create or replace function mobile.upload_error(s mobile.sessions, p_kind text, p_idx integer) returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_grace interval := mobile.timing_seconds('uploadGraceSeconds', 90);
  v_early interval := mobile.timing_seconds('finalShotEarlySeconds', 20);
begin
  if s.status not in ('active', 'submitted') then
    return 'SESSION_CLOSED';
  end if;
  if s.play_started_at is null then
    return 'NOT_STARTED';
  end if;
  if now() > s.deadline_at + v_grace then
    return 'PAST_DEADLINE';
  end if;
  if p_kind = 'screenshot' and p_idx = 3 and now() < s.deadline_at - v_early then
    return 'TOO_EARLY';
  end if;
  if (p_kind = 'screenshot' and p_idx not between 1 and 3) or (p_kind = 'recording' and p_idx <> 0) or p_kind not in ('screenshot', 'recording') then
    return 'BAD_REQUEST';
  end if;
  if exists (select 1 from mobile.session_uploads u where u.session_id = s.id and u.kind = p_kind and u.idx = p_idx) then
    return 'DUPLICATE';
  end if;
  return null;
end
$$;

-- Pre-check before the file is stored (no lock, no write).
create or replace function mobile.check_upload(p_session uuid, p_user uuid, p_nonce_hash text, p_kind text, p_idx integer)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  s mobile.sessions;
begin
  select * into s from mobile.sessions where id = p_session;
  if not found or s.user_id <> p_user or s.nonce_hash <> p_nonce_hash then
    return 'NO_SESSION';
  end if;
  return mobile.upload_error(s, p_kind, p_idx);
end
$$;

create or replace function mobile.record_upload(
  p_session uuid,
  p_user uuid,
  p_nonce_hash text,
  p_kind text,
  p_idx integer,
  p_path text,
  p_bytes integer
) returns void
language plpgsql
set search_path = ''
as $$
declare
  s mobile.sessions := mobile.session_for(p_session, p_user, p_nonce_hash);
  v_err text := mobile.upload_error(s, p_kind, p_idx);
begin
  if v_err is not null then
    raise exception 'MOBILE:%', v_err;
  end if;
  insert into mobile.session_uploads (session_id, kind, idx, storage_path, bytes)
  values (s.id, p_kind, p_idx, p_path, p_bytes);
end
$$;

-- The player ends the session (normal end or quit). Idempotent.
create or replace function mobile.submit_session(p_session uuid, p_user uuid, p_nonce_hash text) returns mobile.sessions
language plpgsql
set search_path = ''
as $$
declare
  s mobile.sessions := mobile.session_for(p_session, p_user, p_nonce_hash);
begin
  if s.status = 'active' then
    update mobile.sessions set status = 'submitted', submitted_at = now()
    where id = s.id returning * into s;
  end if;
  return s;
end
$$;

-- Picks sessions to finalize (FR-105): submitted ones, and active ones whose time ran out.
-- A claim lasts 5 minutes, so a crashed finalizer's work is picked up again.
create or replace function mobile.claim_due(p_limit integer) returns setof mobile.sessions
language plpgsql
set search_path = ''
as $$
declare
  v_load interval := mobile.timing_seconds('loadAllowanceSeconds', 60);
  v_grace interval := mobile.timing_seconds('uploadGraceSeconds', 90);
begin
  update mobile.sessions
  set status = 'submitted', submitted_at = coalesce(submitted_at, now())
  where status = 'active'
    and ((deadline_at is not null and deadline_at + v_grace < now())
      or (play_started_at is null and created_at + v_load + v_grace < now()));

  return query
  update mobile.sessions s
  set finalize_claimed_at = now(), finalize_attempts = s.finalize_attempts + 1
  where s.id in (
    select x.id from mobile.sessions x
    where x.status = 'submitted' and x.finalized_at is null and x.finalize_attempts < 5
      and (x.finalize_claimed_at is null or x.finalize_claimed_at < now() - interval '5 minutes')
      -- wait for the final screenshot's upload window unless it is already in
      and (x.deadline_at is null
        or x.deadline_at + v_grace < now()
        or exists (select 1 from mobile.session_uploads u where u.session_id = x.id and u.kind = 'screenshot' and u.idx = 3))
    order by x.submitted_at
    limit greatest(1, least(p_limit, 50))
    for update skip locked
  )
  returning s.*;
end
$$;

-- Writes the result once (FR-103, FR-104).
create or replace function mobile.finalize_session(
  p_session uuid,
  p_score bigint,
  p_score_raw text,
  p_verdict mobile.verdict,
  p_eligible boolean,
  p_reasons text[],
  p_rule_results jsonb,
  p_telemetry_summary jsonb
) returns mobile.sessions
language plpgsql
set search_path = ''
as $$
declare
  s mobile.sessions;
begin
  update mobile.sessions
  set status = 'finalized',
      finalized_at = now(),
      finalize_claimed_at = null,
      score = p_score,
      score_source = case when p_score is null then null else 'reader' end,
      score_raw = left(p_score_raw, 2000),
      verdict = p_verdict,
      eligible = p_eligible,
      verdict_reasons = coalesce(p_reasons, '{}'),
      rule_results = coalesce(p_rule_results, '{}'::jsonb),
      telemetry_summary = coalesce(p_telemetry_summary, '{}'::jsonb)
  where id = p_session and finalized_at is null
  returning * into s;
  if not found then
    select * into s from mobile.sessions where id = p_session;
  end if;
  return s;
end
$$;

-- Effective rules for one session: most specific row per code (game, then platform, then default).
create or replace function mobile.rules_for(p_platform mobile.platform, p_game_id uuid)
returns table (code text, threshold jsonb, mode mobile.rule_mode)
language sql
stable
set search_path = ''
as $$
  select distinct on (r.code) r.code, r.threshold, r.mode
  from mobile.rules r
  where (r.platform is null or r.platform = p_platform)
    and (r.game_id is null or r.game_id = p_game_id)
  order by r.code, (r.game_id is not null) desc, (r.platform is not null) desc
$$;

revoke all on all functions in schema mobile from public, anon, authenticated;
grant execute on all functions in schema mobile to service_role;
