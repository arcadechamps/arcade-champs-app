-- Tests for 0002_session_functions.sql. Run on a LOCAL database only (backend/db/test.sh):
-- it needs stand-in public.games and public.contests rows and rolls everything back at the end.
\set ON_ERROR_STOP on
begin;

create function pg_temp.expect_error(sql text, code text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'expected MOBILE:% but the call succeeded: %', code, sql;
exception when others then
  if sqlerrm <> 'MOBILE:' || code then
    raise exception 'expected MOBILE:% got "%" for %', code, sqlerrm, sql;
  end if;
end $$;

create function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAILED: %', what; end if;
end $$;

-- fixtures
insert into public.games (id, slug, core, rom_path, is_active) values
  ('00000000-0000-0000-0000-0000000000a1', 'donkey-kong-classics', 'fceumm', 'dk.nes', true),
  ('00000000-0000-0000-0000-0000000000a2', 'space-cadet', 'custom', 'x', true),
  ('00000000-0000-0000-0000-0000000000a3', 'contra', 'fceumm', 'c.nes', false)
on conflict (id) do nothing;
insert into public.contests (id, status, session_duration_seconds) values
  ('00000000-0000-0000-0000-0000000000c1', 'active', 600),
  ('00000000-0000-0000-0000-0000000000c2', 'closed', 600)
on conflict (id) do nothing;

\set u1 '''10000000-0000-0000-0000-000000000001'''
\set u2 '''10000000-0000-0000-0000-000000000002'''
\set dk '''00000000-0000-0000-0000-0000000000a1'''
\set n1 '''aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'''
\set n2 '''bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'''

-- start
select pg_temp.expect_error($$select mobile.start_session('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'practice', 'android', '1', 'play-1.0.1', repeat('a',64), 600)$$, 'PRACTICE_IS_LOCAL');
select pg_temp.expect_error($$select mobile.start_session('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'test', 'android', '1', 'play-1.0.1', repeat('a',64), 600)$$, 'GAME_NOT_PLAYABLE');
select pg_temp.expect_error($$select mobile.start_session('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3', 'test', 'android', '1', 'play-1.0.1', repeat('a',64), 600)$$, 'GAME_NOT_PLAYABLE');
select pg_temp.expect_error($$select mobile.start_session('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'contest', 'android', '1', 'play-1.0.1', repeat('a',64), 60, '00000000-0000-0000-0000-0000000000c2')$$, 'CONTEST_NOT_OPEN');
select pg_temp.expect_error($$select mobile.start_session('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'test', 'android', '1', 'play-1.0.1', repeat('a',64), 600, '00000000-0000-0000-0000-0000000000c1')$$, 'BAD_REQUEST');

create temp table t as
select * from mobile.start_session(:u1, :dk, 'test', 'android', '0.1.0', 'play-1.0.1', :n1, 600);
select pg_temp.ok((select status = 'active' and game_slug = 'donkey-kong-classics' and duration_seconds = 600 and deadline_at is null from t), 'test session starts active without a deadline');
select pg_temp.expect_error($$select mobile.start_session('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'test', 'android', '1', 'play-1.0.1', repeat('c',64), 600)$$, 'SESSION_ACTIVE');

create temp table tc as
select * from mobile.start_session(:u2, :dk, 'contest', 'ios', '0.1.0', 'play-1.0.1', :n2, 30, '00000000-0000-0000-0000-0000000000c1');
select pg_temp.ok((select duration_seconds = 600 from tc), 'contest duration comes from the contest, not the request');

-- heartbeats
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 1, 'p', 10, '{}')$$, (select id from t), :u1, :n1), 'NOT_STARTED');
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 0, 'p', 10, '{}')$$, (select id from t), :u1, :n2), 'NO_SESSION');
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 0, 'p', 10, '{}')$$, (select id from t), :u2, :n1), 'NO_SESSION');
select mobile.record_heartbeat((select id from t), :u1, :n1, 0, 'p0', 10, '{"inputs": 0}');
select pg_temp.ok((select deadline_at = play_started_at + interval '600 seconds' and play_started_at <= now() from mobile.sessions where id = (select id from t)), 'heartbeat 0 fixes play start and deadline');
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 0, 'p', 10, '{}')$$, (select id from t), :u1, :n1), 'DUPLICATE');
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 1, 'p', 10, '{}')$$, (select id from t), :u1, :n1), 'TOO_FAST');
update mobile.telemetry_chunks set received_at = now() - interval '20 seconds' where session_id = (select id from t);
select mobile.record_heartbeat((select id from t), :u1, :n1, 1, 'p1', 10, '{}');
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 400, 'p', 10, '{}')$$, (select id from t), :u1, :n1), 'BAD_REQUEST');

-- load allowance: a late heartbeat 0 cannot push the deadline past created_at + 60 s + duration
update mobile.sessions set created_at = now() - interval '5 minutes' where id = (select id from tc);
select mobile.record_heartbeat((select id from tc), :u2, :n2, 0, 'q0', 10, '{}');
select pg_temp.ok((select play_started_at = created_at + interval '60 seconds' from mobile.sessions where id = (select id from tc)), 'play start is capped at created_at + load allowance');

-- session pre-check
select pg_temp.ok(mobile.check_session((select id from t), :u1, :n1) is null, 'pre-check passes for the owner with the nonce');
select pg_temp.ok(mobile.check_session((select id from t), :u1, :n2) = 'NO_SESSION', 'pre-check refuses a wrong nonce');
select pg_temp.ok(mobile.check_session(gen_random_uuid(), :u1, :n1) = 'NO_SESSION', 'pre-check refuses an unknown session');

-- uploads
select pg_temp.ok(mobile.check_upload((select id from t), :u1, :n1, 'screenshot', 3) = 'TOO_EARLY', 'screenshot 3 refused long before the deadline');
select pg_temp.ok(mobile.check_upload((select id from t), :u1, :n2, 'screenshot', 1) = 'NO_SESSION', 'wrong nonce refused at pre-check');
select pg_temp.ok(mobile.check_upload((select id from t), :u1, :n1, 'screenshot', 4) = 'BAD_REQUEST', 'bad index refused');
select mobile.record_upload((select id from t), :u1, :n1, 'screenshot', 1, 's1', 1000);
select pg_temp.expect_error(format($$select mobile.record_upload(%L, %L, %L, 'screenshot', 1, 's1', 1000)$$, (select id from t), :u1, :n1), 'DUPLICATE');
update mobile.sessions set play_started_at = now() - interval '605 seconds', deadline_at = now() - interval '5 seconds' where id = (select id from t);
select mobile.record_upload((select id from t), :u1, :n1, 'screenshot', 3, 's3', 1000);
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 2, 'p', 10, '{}')$$, (select id from t), :u1, :n1), 'TOO_FAST');
update mobile.telemetry_chunks set received_at = now() - interval '20 seconds' where session_id = (select id from t);
update mobile.sessions set deadline_at = now() - interval '31 seconds' where id = (select id from t);
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 2, 'p', 10, '{}')$$, (select id from t), :u1, :n1), 'PAST_DEADLINE');
update mobile.sessions set deadline_at = now() - interval '91 seconds' where id = (select id from t);
select pg_temp.ok(mobile.check_upload((select id from t), :u1, :n1, 'screenshot', 2) = 'PAST_DEADLINE', 'uploads refused after deadline + upload grace');

-- submit, claim, finalize
select pg_temp.ok((select (mobile.submit_session((select id from t), :u1, :n1)).status = 'submitted'), 'submit moves the session to submitted');
select pg_temp.ok((select (mobile.submit_session((select id from t), :u1, :n1)).status = 'submitted'), 'submit is idempotent');
select pg_temp.expect_error(format($$select mobile.record_heartbeat(%L, %L, %L, 3, 'p', 10, '{}')$$, (select id from t), :u1, :n1), 'SESSION_CLOSED');
select pg_temp.ok(mobile.check_session((select id from t), :u1, :n1) = 'SESSION_CLOSED', 'pre-check refuses a closed session');
select pg_temp.ok((select count(*) = 1 from mobile.claim_due(10) c where c.id = (select id from t)), 'a submitted session is claimed once');
select pg_temp.ok((select count(*) = 0 from mobile.claim_due(10) c where c.id = (select id from t)), 'a claimed session is not claimed again within 5 minutes');
select (mobile.finalize_session((select id from t), 4200, '"4200"', 'clean', true, '{}', '{"MIN_INPUTS": {"value": 120}}', '{"inputs": 120}')).id is not null;
select pg_temp.ok((select status = 'finalized' and score = 4200 and score_source = 'reader' and eligible and verdict = 'clean' from mobile.sessions where id = (select id from t)), 'finalize writes the result');
select (mobile.finalize_session((select id from t), 1, null, 'suspected', false, '{}', '{}', '{}')).id is not null;
select pg_temp.ok((select score = 4200 from mobile.sessions where id = (select id from t)), 'finalize never overwrites a finished session');

-- a crashed app never blocks the next start: an expired active session is closed by start_session
update mobile.sessions set play_started_at = now() - interval '21 minutes', deadline_at = now() - interval '11 minutes' where id = (select id from tc);
select (mobile.start_session(:u2, :dk, 'test', 'ios', '0.1.0', 'play-1.0.1', repeat('d', 64), 600)).id;
select pg_temp.ok((select status = 'submitted' from mobile.sessions where id = (select id from tc)), 'expired active session is closed on the next start');

-- rule precedence: game beats platform beats default
insert into mobile.rules (code, platform, threshold, mode) values ('MAX_APS', 'android', '{"max": 20}', 'shadow');
insert into mobile.rules (code, platform, game_id, threshold, mode) values ('MAX_APS', 'android', :dk, '{"max": 12}', 'flag');
select pg_temp.ok((select threshold ->> 'max' = '12' and mode = 'flag' from mobile.rules_for('android', :dk) where code = 'MAX_APS'), 'game-specific rule wins');
select pg_temp.ok((select threshold ->> 'max' = '20' from mobile.rules_for('android', gen_random_uuid()) where code = 'MAX_APS'), 'platform rule beats the default');
select pg_temp.ok((select threshold ->> 'max' = '30' from mobile.rules_for('ios', :dk) where code = 'MAX_APS'), 'default applies to other platforms');

select 'session function tests: all passed' as result;
rollback;
