// mobile-session Edge Function (FR-100 to FR-103). One function, five actions:
//   POST /mobile-session/start          JSON {gameId, mode, contestId?, platform, appVersion, pageVersion?}
//   POST /mobile-session/heartbeat      JSON HeartbeatBody (max 64 KB)
//   POST /mobile-session/upload         multipart: kind=screenshot, index=1|2|3, file=<png>
//   POST /mobile-session/recording-url  JSON {mime} -> signed upload URL for the recording
//   POST /mobile-session/submit         -> 202, result is computed on the server
//   GET  /mobile-session/status?id=...  -> what the player may see
// Every call needs the player's access token (Authorization: Bearer). Session calls also need
// x-session-id and x-session-nonce. The nonce stays in the app; it never goes to the WebView page.
import { z } from 'zod';
import { finalizeSession, gzipJson } from './finalize.ts';
import { isPng } from './score.ts';
import { HeartbeatBody, summarize } from './telemetry.ts';
import { BUCKETS, type Deps, type SessionRow } from './types.ts';

export const MAX_HEARTBEAT_BYTES = 64 * 1024;
export const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;

const STATUS: Record<string, number> = {
  BAD_REQUEST: 400, PRACTICE_IS_LOCAL: 400, UNAUTHORIZED: 401, CONTESTS_DISABLED: 403, NO_SESSION: 404,
  SESSION_ACTIVE: 409, DUPLICATE: 409, NOT_STARTED: 409, SESSION_CLOSED: 409, PAST_DEADLINE: 410,
  PAYLOAD_TOO_LARGE: 413, UNSUPPORTED_MEDIA: 415, GAME_NOT_PLAYABLE: 422, CONTEST_NOT_OPEN: 422,
  TOO_EARLY: 425, TOO_FAST: 429,
};

class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-session-id, x-session-nonce, x-client-info',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors } });
}

// Any 8-4-4-4-12 hex id (zod's uuid() also checks the RFC version bits, which ids from other systems may not have).
const uuid = z.guid();
const StartBody = z.object({
  gameId: uuid,
  mode: z.enum(['test', 'contest']),
  contestId: uuid.optional(),
  platform: z.enum(['android', 'ios']),
  appVersion: z.string().min(1).max(32),
  pageVersion: z.string().regex(/^play-\d+\.\d+\.\d+$/).optional(),
});

async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Maps a database error `MOBILE:<CODE>` to an ApiError; rethrows anything else. */
function dbError(e: unknown): never {
  const m = /MOBILE:([A-Z_]+)/.exec(e instanceof Error ? e.message : String(e));
  if (m) throw new ApiError(m[1]);
  throw e;
}

async function readLimited(req: Request, max: number): Promise<Uint8Array> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > max) throw new ApiError('PAYLOAD_TOO_LARGE');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > max) throw new ApiError('PAYLOAD_TOO_LARGE');
  return buf;
}

function publicView(s: SessionRow) {
  const underReview = s.verdict === 'suspected' && s.review_decision === null;
  return {
    sessionId: s.id,
    status: s.status,
    durationSeconds: s.duration_seconds,
    playStartedAt: s.play_started_at?.toISOString() ?? null,
    deadlineAt: s.deadline_at?.toISOString() ?? null,
    score: s.finalized_at ? s.score : null,
    // Players never see rule names or thresholds (plan section 7).
    result: !s.finalized_at ? 'pending' : underReview ? 'under_review' : s.eligible ? 'counted' : 'not_counted',
  };
}

export function createHandler(deps: Deps) {
  async function auth(req: Request): Promise<string> {
    const h = req.headers.get('authorization') ?? '';
    const jwt = h.startsWith('Bearer ') ? h.slice(7) : '';
    const user = jwt ? await deps.userFromJwt(jwt) : null;
    if (!user) throw new ApiError('UNAUTHORIZED');
    return user;
  }

  async function sessionHeaders(req: Request) {
    const sessionId = req.headers.get('x-session-id') ?? '';
    const nonce = req.headers.get('x-session-nonce') ?? '';
    if (!uuid.safeParse(sessionId).success || !/^[A-Za-z0-9_-]{43}$/.test(nonce)) throw new ApiError('NO_SESSION');
    return { sessionId, nonceHash: await sha256Hex(nonce) };
  }

  async function start(req: Request, userId: string) {
    const parsed = StartBody.safeParse(JSON.parse(new TextDecoder().decode(await readLimited(req, 4096)) || 'null'));
    if (!parsed.success) throw new ApiError('BAD_REQUEST');
    const b = parsed.data;
    if (b.mode === 'contest' && !deps.env.contestsEnabled) throw new ApiError('CONTESTS_DISABLED');
    if ((b.mode === 'contest') !== !!b.contestId) throw new ApiError('BAD_REQUEST');
    const nonce = base64url(deps.randomBytes(32));
    const s = await deps.db
      .startSession({
        userId, gameId: b.gameId, mode: b.mode, platform: b.platform, appVersion: b.appVersion,
        pageVersion: b.pageVersion ?? null, nonceHash: await sha256Hex(nonce),
        durationSeconds: deps.env.testSessionSeconds, contestId: b.contestId ?? null,
      })
      .catch(dbError);
    deps.log('start', { session: s.id, user: userId, game: s.game_slug, mode: s.mode, platform: s.platform });
    return json(201, { ...publicView(s), nonce, serverNow: new Date(deps.now()).toISOString() });
  }

  async function heartbeat(req: Request, userId: string) {
    const { sessionId, nonceHash } = await sessionHeaders(req);
    const raw = await readLimited(req, MAX_HEARTBEAT_BYTES);
    let body: unknown;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      throw new ApiError('BAD_REQUEST');
    }
    const parsed = HeartbeatBody.safeParse(body);
    if (!parsed.success) throw new ApiError('BAD_REQUEST');
    const hb = parsed.data;
    const pre = await deps.db.checkSession({ sessionId, userId, nonceHash });
    if (pre) throw new ApiError(pre);
    const path = `${userId}/${sessionId}/hb_${String(hb.seq).padStart(4, '0')}.json.gz`;
    const gz = await gzipJson(hb);
    await deps.storage.put(BUCKETS.telemetry, path, gz, 'application/gzip');
    try {
      const s = await deps.db.recordHeartbeat({ sessionId, userId, nonceHash, seq: hb.seq, path, bytes: gz.length, summary: summarize(hb) });
      return json(200, { ...publicView(s), serverNow: new Date(deps.now()).toISOString() });
    } catch (e) {
      // DUPLICATE keeps the first stored copy; anything else removes the file we just wrote.
      if (!/MOBILE:DUPLICATE/.test(String(e))) await deps.storage.remove(BUCKETS.telemetry, path).catch(() => undefined);
      dbError(e);
    }
  }

  async function upload(req: Request, userId: string) {
    const { sessionId, nonceHash } = await sessionHeaders(req);
    if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) throw new ApiError('UNSUPPORTED_MEDIA');
    if (Number(req.headers.get('content-length') ?? '0') > MAX_SCREENSHOT_BYTES + 64 * 1024) throw new ApiError('PAYLOAD_TOO_LARGE');
    const form = await req.formData().catch(() => null);
    const kind = form?.get('kind');
    const idx = Number(form?.get('index'));
    const file = form?.get('file');
    if (kind !== 'screenshot' || ![1, 2, 3].includes(idx) || !(file instanceof Blob)) throw new ApiError('BAD_REQUEST');
    const pre = await deps.db.checkUpload({ sessionId, userId, nonceHash, kind, idx });
    if (pre) throw new ApiError(pre);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isPng(bytes)) throw new ApiError('UNSUPPORTED_MEDIA');
    const path = `${userId}/${sessionId}/shot_${idx}.png`;
    await deps.storage.put(BUCKETS.screenshots, path, bytes, 'image/png');
    try {
      await deps.db.recordUpload({ sessionId, userId, nonceHash, kind, idx, path, bytes: bytes.length });
    } catch (e) {
      if (!/MOBILE:DUPLICATE/.test(String(e))) await deps.storage.remove(BUCKETS.screenshots, path).catch(() => undefined);
      dbError(e);
    }
    return json(201, { ok: true, index: idx });
  }

  async function recordingUrl(req: Request, userId: string) {
    const { sessionId, nonceHash } = await sessionHeaders(req);
    const body = z.object({ mime: z.enum(['video/webm', 'video/mp4']) }).safeParse(
      JSON.parse(new TextDecoder().decode(await readLimited(req, 1024)) || 'null'),
    );
    if (!body.success) throw new ApiError('BAD_REQUEST');
    const pre = await deps.db.checkUpload({ sessionId, userId, nonceHash, kind: 'recording', idx: 0 });
    if (pre) throw new ApiError(pre);
    const path = `${userId}/${sessionId}/recording.${body.data.mime === 'video/webm' ? 'webm' : 'mp4'}`;
    const signed = await deps.storage.signedUploadUrl(BUCKETS.recordings, path);
    return json(200, { path, ...signed });
  }

  async function submit(req: Request, userId: string) {
    const { sessionId, nonceHash } = await sessionHeaders(req);
    const s = await deps.db.submitSession({ sessionId, userId, nonceHash }).catch(dbError);
    // A recording uploaded through the signed URL is recorded now, if it exists.
    for (const ext of ['webm', 'mp4']) {
      const path = `${userId}/${sessionId}/recording.${ext}`;
      const size = await deps.storage.size(BUCKETS.recordings, path).catch(() => null);
      if (size) {
        await deps.db.recordUpload({ sessionId, userId, nonceHash, kind: 'recording', idx: 0, path, bytes: size }).catch(() => undefined);
        break;
      }
    }
    if (!s.finalized_at) {
      deps.background(finalizeSession(deps, s).catch((e) => deps.log('finalize_failed', { session: s.id, error: String(e) })));
    }
    return json(202, publicView(s));
  }

  async function status(url: URL, userId: string) {
    const id = url.searchParams.get('id') ?? '';
    if (!uuid.safeParse(id).success) throw new ApiError('BAD_REQUEST');
    const s = await deps.db.sessionForUser(id, userId);
    if (!s) throw new ApiError('NO_SESSION');
    return json(200, publicView(s));
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    const action = url.pathname.split('/').filter(Boolean).pop() ?? '';
    try {
      const userId = await auth(req);
      if (req.method === 'POST' && action === 'start') return await start(req, userId);
      if (req.method === 'POST' && action === 'heartbeat') return await heartbeat(req, userId);
      if (req.method === 'POST' && action === 'upload') return await upload(req, userId);
      if (req.method === 'POST' && action === 'recording-url') return await recordingUrl(req, userId);
      if (req.method === 'POST' && action === 'submit') return await submit(req, userId);
      if (req.method === 'GET' && action === 'status') return await status(url, userId);
      return json(404, { error: 'NOT_FOUND' });
    } catch (e) {
      if (e instanceof ApiError) return json(STATUS[e.code] ?? 400, { error: e.code });
      if (e instanceof SyntaxError) return json(400, { error: 'BAD_REQUEST' });
      deps.log('error', { action, error: e instanceof Error ? e.message : String(e) });
      return json(500, { error: 'INTERNAL' });
    }
  };
}
