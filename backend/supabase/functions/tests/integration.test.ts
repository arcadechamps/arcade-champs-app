// End-to-end: the real handler and the real database functions on a LOCAL Postgres, with in-memory storage,
// a fake score reader and fake auth. Skipped unless TEST_DATABASE_URL is set (backend/db/test.sh applies
// the migrations first). Refuses Supabase hosts: it writes fixture rows.
import postgres from 'postgres';
import { assert, assertEquals } from './assert.ts';
import { createDb, PG_OPTIONS } from '../_shared/deps.ts';
import { finalizeDue } from '../_shared/finalize.ts';
import { createHandler } from '../_shared/handler.ts';
import { BUCKETS, type Deps, type Storage } from '../_shared/types.ts';

const DB_URL = Deno.env.get('TEST_DATABASE_URL');
const enabled = !!DB_URL && !/supabase\.(co|com)/.test(DB_URL);

const U1 = '20000000-0000-0000-0000-000000000001';
const U2 = '20000000-0000-0000-0000-000000000002';
const GAME = '00000000-0000-0000-0000-0000000000b1';
const TOKENS: Record<string, string> = { 'token-u1': U1, 'token-u2': U2 };

function memoryStorage() {
  const files = new Map<string, Uint8Array>();
  let puts = 0;
  const s: Storage & { files: Map<string, Uint8Array>; puts: () => number } = {
    files,
    puts: () => puts,
    async put(b, p, bytes) { puts++; if (!files.has(`${b}/${p}`)) files.set(`${b}/${p}`, bytes); },
    async get(b, p) { return files.get(`${b}/${p}`) ?? null; },
    async remove(b, p) { files.delete(`${b}/${p}`); },
    async signedUploadUrl(b, p) { return { url: `https://storage.test/${b}/${p}?sig=1`, token: 't' }; },
    async size(b, p) { return files.get(`${b}/${p}`)?.length ?? null; },
  };
  return s;
}

function png(size = 800): Uint8Array {
  const b = new Uint8Array(size);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return b;
}

Deno.test({
  name: 'mobile-session: full flow on a real database',
  ignore: !enabled,
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
    const sql = postgres(DB_URL!, { ...PG_OPTIONS, max: 2, onnotice: () => {} });
    try {
      await sql`alter table public.games add column if not exists title text`;
      await sql`insert into public.games (id, slug, core, rom_path, is_active, title)
                values (${GAME}, 'donkey-kong-classics', 'fceumm', 'dk.nes', true, 'Donkey Kong Classics')
                on conflict (id) do update set title = excluded.title, is_active = true`;
      await sql`delete from mobile.sessions where user_id in (${U1}::uuid, ${U2}::uuid)`;

      const storage = memoryStorage();
      const pending: Promise<unknown>[] = [];
      let readerMode: 'ok' | 'down' = 'ok';
      const readerCalls: string[] = [];
      const logs: string[] = [];
      const deps: Deps = {
        db: createDb(sql),
        storage,
        reader: {
          async read(_png, game) {
            readerCalls.push(game);
            if (readerMode === 'down') throw new Error('n8n unavailable');
            return { score: 4200, raw: '"4200"' };
          },
        },
        userFromJwt: async (jwt) => TOKENS[jwt] ?? null,
        env: { contestsEnabled: false, testSessionSeconds: 600, readShot2: false },
        now: () => Date.now(),
        randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
        background: (p) => { pending.push(p); },
        log: (e) => { logs.push(e); },
      };
      const handle = createHandler(deps);
      const call = (path: string, init: RequestInit & { token?: string; session?: { id: string; nonce: string } } = {}) => {
        const headers = new Headers(init.headers);
        if (init.token !== undefined) headers.set('authorization', `Bearer ${init.token}`);
        if (init.session) { headers.set('x-session-id', init.session.id); headers.set('x-session-nonce', init.session.nonce); }
        return handle(new Request(`https://fn.test/functions/v1/mobile-session/${path}`, { ...init, headers }));
      };
      const postJson = (path: string, body: unknown, opt: { token?: string; session?: { id: string; nonce: string } }) =>
        call(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' }, ...opt });
      const uploadShot = (index: number, opt: { token: string; session: { id: string; nonce: string } }, bytes = png()) => {
        const form = new FormData();
        form.append('kind', 'screenshot');
        form.append('index', String(index));
        form.append('file', new Blob([new Uint8Array(bytes)], { type: 'image/png' }), 'shot.png');
        return call('upload', { method: 'POST', body: form, ...opt });
      };
      const backdateHeartbeats = (id: string) => sql`update mobile.telemetry_chunks set received_at = now() - interval '10 seconds' where session_id = ${id}::uuid`;
      const startBody = { gameId: GAME, mode: 'test', platform: 'android', appVersion: '0.1.0', pageVersion: 'play-1.0.1' };

      // auth and validation
      assertEquals((await postJson('start', startBody, {})).status, 401);
      assertEquals((await postJson('start', startBody, { token: 'nope' })).status, 401);
      assertEquals((await postJson('start', { ...startBody, mode: 'practice' }, { token: 'token-u1' })).status, 400);
      assertEquals((await postJson('start', { ...startBody, mode: 'contest', contestId: GAME }, { token: 'token-u1' })).status, 403);

      // start
      const r1 = await postJson('start', startBody, { token: 'token-u1' });
      assertEquals(r1.status, 201);
      const s1 = await r1.json();
      assert(/^[A-Za-z0-9_-]{43}$/.test(s1.nonce), 'nonce is 32 random bytes, base64url');
      assertEquals([s1.status, s1.durationSeconds, s1.deadlineAt, s1.result], ['active', 600, null, 'pending']);
      const sess = { id: s1.sessionId as string, nonce: s1.nonce as string };
      const stored = await sql`select nonce_hash from mobile.sessions where id = ${sess.id}::uuid`;
      assert(stored[0].nonce_hash !== sess.nonce && stored[0].nonce_hash.length === 64, 'only the nonce hash is stored');
      assertEquals((await postJson('start', startBody, { token: 'token-u1' })).status, 409);

      // heartbeats: forged nonce stores nothing; seq 0 fixes the deadline; rate limit; size limit
      const putsBefore = storage.puts();
      const forged = { id: sess.id, nonce: 'A'.repeat(43) };
      assertEquals((await postJson('heartbeat', { seq: 0, page: [] }, { token: 'token-u1', session: forged })).status, 404);
      assertEquals((await postJson('heartbeat', { seq: 0, page: [] }, { token: 'token-u2', session: sess })).status, 404);
      assertEquals(storage.puts(), putsBefore, 'nothing is written to storage for a refused session');
      assertEquals((await postJson('heartbeat', { seq: 0, page: [{ type: 'keyboard-event' }] }, { token: 'token-u1', session: sess })).status, 400);

      const hb0 = await postJson('heartbeat', { seq: 0, page: [{ type: 'ac_frame', frame: 0, raf: 0, perf: 0, wall: 1, hidden: 0 }] }, { token: 'token-u1', session: sess });
      assertEquals(hb0.status, 200);
      const hb0Body = await hb0.json();
      assertEquals(new Date(hb0Body.deadlineAt).getTime() - new Date(hb0Body.playStartedAt).getTime(), 600_000);
      assertEquals((await postJson('heartbeat', { seq: 1, page: [] }, { token: 'token-u1', session: sess })).status, 429);
      await backdateHeartbeats(sess.id);

      const batch = (from: number) => ({ type: 'ac_input_batch', total: 0,
        events: Array.from({ length: 200 }, (_, k) => ({ t: from + k * 300, p: 0, i: k % 8, s: 'touch' })) });
      const frames = Array.from({ length: 20 }, (_, k) => ({ type: 'ac_frame', frame: k * 120, raf: k * 120, perf: k * 2000, wall: 1e12 + k * 2000, hidden: 0 }));
      const hb1 = await postJson('heartbeat', { seq: 1, page: [batch(1000), batch(61_000), batch(121_000), ...frames], app: { focus: [{ t: 5, state: 'active' }] } }, { token: 'token-u1', session: sess });
      assertEquals(hb1.status, 200);
      await backdateHeartbeats(sess.id);
      const huge = 'x'.repeat(70 * 1024);
      assertEquals((await call('heartbeat', { method: 'POST', body: huge, token: 'token-u1', session: sess })).status, 413);

      // uploads: index window by server clock, once per index, PNG only
      assertEquals((await uploadShot(1, { token: 'token-u1', session: sess })).status, 201);
      assertEquals((await uploadShot(1, { token: 'token-u1', session: sess })).status, 409);
      assertEquals((await uploadShot(3, { token: 'token-u1', session: sess })).status, 425);
      assertEquals((await uploadShot(2, { token: 'token-u1', session: sess }, new Uint8Array(900))).status, 415);
      await sql`update mobile.sessions set play_started_at = now() - interval '601 seconds', deadline_at = now() - interval '1 second' where id = ${sess.id}::uuid`;
      assertEquals((await uploadShot(3, { token: 'token-u1', session: sess })).status, 201);
      const rec = await postJson('recording-url', { mime: 'video/webm' }, { token: 'token-u1', session: sess });
      assertEquals(rec.status, 200);
      assertEquals((await rec.json()).path, `${U1}/${sess.id}/recording.webm`);

      // submit: 202 now, server reads the score and judges in the background
      const sub = await postJson('submit', {}, { token: 'token-u1', session: sess });
      assertEquals(sub.status, 202);
      await Promise.all(pending.splice(0));
      assertEquals(readerCalls, ['Donkey Kong Classics']);
      const st = await call(`status?id=${sess.id}`, { method: 'GET', token: 'token-u1' });
      const view = await st.json();
      assertEquals([view.status, view.score, view.result], ['finalized', 4200, 'counted']);
      assert(!('verdict' in view) && !('reasons' in view), 'players never see rule details');
      assertEquals((await call(`status?id=${sess.id}`, { method: 'GET', token: 'token-u2' })).status, 404);
      const row = (await sql`select verdict, eligible, rule_results, telemetry_summary from mobile.sessions where id = ${sess.id}::uuid`)[0];
      assertEquals([row.verdict, row.eligible], ['clean', true]);
      assertEquals(row.telemetry_summary.inputs, 600);
      assertEquals(row.rule_results.MIN_INPUTS.value, 600);
      assertEquals(row.rule_results.SPEED_ANOMALY.value.anomalous, 0);
      assertEquals((await postJson('heartbeat', { seq: 2, page: [] }, { token: 'token-u1', session: sess })).status, 409, 'no data after the session is closed');
      assertEquals((await finalizeDue(deps)).finalized, 0, 'a finished session is never judged twice');

      // second session: no final screenshot and the reader down -> not counted, after the retries
      const s2 = await (await postJson('start', startBody, { token: 'token-u2' })).json();
      const sess2 = { id: s2.sessionId as string, nonce: s2.nonce as string };
      assertEquals((await postJson('heartbeat', { seq: 0, page: [] }, { token: 'token-u2', session: sess2 })).status, 200);
      await sql`update mobile.sessions set play_started_at = now() - interval '700 seconds', deadline_at = now() - interval '100 seconds' where id = ${sess2.id}::uuid`;
      readerMode = 'down';
      const due = await finalizeDue(deps);
      assertEquals(due.finalized, 1, 'an abandoned session is finished by the cron path');
      const row2 = (await sql`select status, score, eligible, verdict, verdict_reasons from mobile.sessions where id = ${sess2.id}::uuid`)[0];
      assertEquals([row2.status, row2.score, row2.eligible, row2.verdict], ['finalized', null, false, 'suspected']);
      assert(row2.verdict_reasons.includes('LATE_OR_MISSING_FINAL_SHOT'));
      assert(!logs.includes('error'), 'no unexpected server errors');
    } finally {
      await sql.end();
    }
  },
});

Deno.test({
  name: 'mobile-session: reader outage is retried, then the session is closed without a score',
  ignore: !enabled,
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
    const sql = postgres(DB_URL!, { ...PG_OPTIONS, max: 2, onnotice: () => {} });
    try {
      await sql`delete from mobile.sessions where user_id = ${U1}::uuid`;
      const storage = memoryStorage();
      const nonceHash = 'c'.repeat(64);
      const [s] = await sql`select * from mobile.start_session(${U1}::uuid, ${GAME}::uuid, 'test', 'ios', '0.1.0', 'play-1.0.1', ${nonceHash}, 600)`;
      await sql`update mobile.sessions set play_started_at = now() - interval '700 seconds', deadline_at = now() - interval '100 seconds' where id = ${s.id}`;
      await sql`insert into mobile.session_uploads (session_id, kind, idx, storage_path, bytes) values (${s.id}, 'screenshot', 3, 'p/shot_3.png', 800)`;
      await storage.put(BUCKETS.screenshots, 'p/shot_3.png', png(), 'image/png');
      let calls = 0;
      const deps: Deps = {
        db: createDb(sql), storage,
        reader: { read: async () => { calls++; throw new Error('timeout'); } },
        userFromJwt: async () => null,
        env: { contestsEnabled: false, testSessionSeconds: 600, readShot2: false },
        now: () => Date.now(), randomBytes: (n) => new Uint8Array(n), background: () => {}, log: () => {},
      };
      for (let attempt = 1; attempt <= 3; attempt++) {
        const out = await finalizeDue(deps);
        if (attempt < 3) assertEquals(out.retry_later, 1, `attempt ${attempt} waits for the reader`);
        else assertEquals(out.finalized, 1, 'third attempt closes the session');
        await sql`update mobile.sessions set finalize_claimed_at = now() - interval '6 minutes' where id = ${s.id}`;
      }
      assertEquals(calls, 3);
      const row = (await sql`select score, eligible, verdict_reasons from mobile.sessions where id = ${s.id}`)[0];
      assertEquals([row.score, row.eligible], [null, false]);
      assert(row.verdict_reasons.includes('SCORE_READER_UNAVAILABLE'));
    } finally {
      await sql.end();
    }
  },
});
