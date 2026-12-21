// Real dependencies for the mobile-* Edge Functions (Deno). Reads only MOBILE_* secrets plus the ones Supabase
// provides to every function (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL).
import postgres from 'postgres';
import { createClient } from '@supabase/supabase-js';
import { readScore } from './score.ts';
import type { Db, Deps, Reader, SessionRow, Storage } from './types.ts';

type Sql = ReturnType<typeof postgres>;

/** Connection options shared by the functions and the tests. bigint (scores) is read as a JS number:
 * scores stay far below 2^53, and the website stores them as bigint too. */
export const PG_OPTIONS = {
  prepare: false,
  types: {
    bigint: { to: 20, from: [20], parse: (x: string) => Number(x), serialize: (x: unknown) => String(x) },
  },
};

export function createDb(sql: Sql): Db {
  const one = async <T>(q: Promise<T[]>): Promise<T> => (await q)[0];
  return {
    startSession: (a) =>
      one(sql<SessionRow[]>`select * from mobile.start_session(
        ${a.userId}::uuid, ${a.gameId}::uuid, ${a.mode}::mobile.session_mode, ${a.platform}::mobile.platform,
        ${a.appVersion}, ${a.pageVersion}, ${a.nonceHash}, ${a.durationSeconds}::int, ${a.contestId}::uuid)`),
    checkSession: async (a) =>
      (await one(sql<{ e: string | null }[]>`select mobile.check_session(${a.sessionId}::uuid, ${a.userId}::uuid, ${a.nonceHash}) as e`)).e,
    recordHeartbeat: (a) =>
      one(sql<SessionRow[]>`select * from mobile.record_heartbeat(
        ${a.sessionId}::uuid, ${a.userId}::uuid, ${a.nonceHash}, ${a.seq}::int, ${a.path}, ${a.bytes}::int, ${sql.json(a.summary)}::jsonb)`),
    checkUpload: async (a) =>
      (await one(sql<{ e: string | null }[]>`select mobile.check_upload(${a.sessionId}::uuid, ${a.userId}::uuid, ${a.nonceHash}, ${a.kind}, ${a.idx}::int) as e`)).e,
    recordUpload: async (a) => {
      await sql`select mobile.record_upload(${a.sessionId}::uuid, ${a.userId}::uuid, ${a.nonceHash}, ${a.kind}, ${a.idx}::int, ${a.path}, ${a.bytes}::int)`;
    },
    submitSession: (a) =>
      one(sql<SessionRow[]>`select * from mobile.submit_session(${a.sessionId}::uuid, ${a.userId}::uuid, ${a.nonceHash})`),
    sessionForUser: async (id, user) =>
      (await sql<SessionRow[]>`select * from mobile.sessions where id = ${id}::uuid and user_id = ${user}::uuid`)[0] ?? null,
    claimDue: (limit) => sql<SessionRow[]>`select * from mobile.claim_due(${limit}::int)`,
    chunks: (id) => sql<{ seq: number; path: string }[]>`select seq, storage_path as path from mobile.telemetry_chunks where session_id = ${id}::uuid order by seq`,
    uploads: (id) => sql<{ kind: string; idx: number; path: string }[]>`select kind, idx, storage_path as path from mobile.session_uploads where session_id = ${id}::uuid`,
    rulesFor: (platform, gameId) =>
      sql<{ code: string; threshold: Record<string, unknown>; mode: 'off' | 'shadow' | 'flag' | 'reject' }[]>`select * from mobile.rules_for(${platform}::mobile.platform, ${gameId}::uuid)`,
    pageVersions: () => sql<{ version: string; status: 'current' | 'allowed' | 'retired' }[]>`select version, status::text as status from mobile.page_versions`,
    gameTitle: async (gameId) => (await sql<{ title: string }[]>`select title from public.games where id = ${gameId}::uuid`)[0]?.title ?? null,
    finalize: (a) =>
      one(sql<SessionRow[]>`select * from mobile.finalize_session(
        ${a.sessionId}::uuid, ${a.score}, ${a.scoreRaw}, ${a.verdict}::mobile.verdict, ${a.eligible},
        ${a.reasons}::text[], ${sql.json(a.ruleResults as never)}::jsonb, ${sql.json(a.telemetrySummary as never)}::jsonb)`),
  };
}

export function createStorage(url: string, serviceKey: string): Storage {
  const sb = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    async put(bucket, path, bytes, contentType) {
      const { error } = await sb.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
      if (error && !/exists|Duplicate/i.test(error.message)) throw new Error(`storage put ${bucket}: ${error.message}`);
    },
    async get(bucket, path) {
      const { data, error } = await sb.storage.from(bucket).download(path);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async remove(bucket, path) {
      await sb.storage.from(bucket).remove([path]);
    },
    async signedUploadUrl(bucket, path) {
      const { data, error } = await sb.storage.from(bucket).createSignedUploadUrl(path);
      if (error || !data) throw new Error(`signed url ${bucket}: ${error?.message}`);
      return { url: data.signedUrl, token: data.token };
    },
    async size(bucket, path) {
      const dir = path.split('/').slice(0, -1).join('/');
      const name = path.split('/').pop();
      const { data } = await sb.storage.from(bucket).list(dir, { search: name });
      const hit = data?.find((f) => f.name === name);
      return hit ? Number((hit.metadata as { size?: number } | null)?.size ?? 0) || null : null;
    },
  };
}

function env(name: string): string | undefined {
  return Deno.env.get(name) ?? undefined;
}

let cached: Deps | null = null;

/** Builds the real dependencies once per worker. */
export function realDeps(): Deps {
  if (cached) return cached;
  const supabaseUrl = env('SUPABASE_URL')!;
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')!;
  // Transaction pooler URL in MOBILE_DB_URL is preferred (many short connections); falls back to SUPABASE_DB_URL.
  const sql = postgres(env('MOBILE_DB_URL') ?? env('SUPABASE_DB_URL')!, { ...PG_OPTIONS, max: 1, idle_timeout: 10 });
  const auth = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const readerUrl = env('MOBILE_SCORE_READER_URL');
  const readerSecret = env('MOBILE_SCORE_READER_SECRET');
  const reader: Reader | null = readerUrl && readerSecret
    ? { read: (png, game) => readScore({ url: readerUrl, secret: readerSecret }, png, game) }
    : null;
  cached = {
    db: createDb(sql),
    storage: createStorage(supabaseUrl, serviceKey),
    reader,
    async userFromJwt(jwt) {
      const { data, error } = await auth.auth.getUser(jwt);
      return error || !data.user ? null : data.user.id;
    },
    env: {
      contestsEnabled: env('MOBILE_CONTESTS_ENABLED') === 'true',
      testSessionSeconds: Math.min(3600, Math.max(30, Number(env('MOBILE_TEST_SESSION_SECONDS') ?? 600) || 600)),
      readShot2: env('MOBILE_READ_SHOT2') === 'true',
    },
    now: () => Date.now(),
    randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
    background(p) {
      const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
      if (rt) rt.waitUntil(p);
      else void p;
    },
    log(event, data) {
      console.log(JSON.stringify({ fn: 'mobile', event, ...data }));
    },
  };
  return cached;
}
