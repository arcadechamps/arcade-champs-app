// Turns a submitted session into a result (FR-103 to FR-105): read the score from screenshot 3 on the server,
// merge stored telemetry, run the rules, write the verdict once. Used by mobile-session (right after submit)
// and by mobile-finalize (cron), so a session that is never submitted is still finished.
import { evaluate } from './rules.ts';
import { HeartbeatBody, mergeHeartbeats, type Evidence } from './telemetry.ts';
import { BUCKETS, type Deps, type SessionRow } from './types.ts';

export const READER_ATTEMPTS = 3;

async function gunzipJson(bytes: Uint8Array): Promise<unknown> {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

export async function gzipJson(value: unknown): Promise<Uint8Array> {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function loadEvidence(deps: Deps, s: SessionRow): Promise<{ ev: Evidence; unreadable: number }> {
  const bodies: HeartbeatBody[] = [];
  let unreadable = 0;
  for (const c of await deps.db.chunks(s.id)) {
    const bytes = await deps.storage.get(BUCKETS.telemetry, c.path);
    if (!bytes) { unreadable++; continue; }
    const parsed = HeartbeatBody.safeParse(await gunzipJson(bytes).catch(() => null));
    if (parsed.success) bodies.push(parsed.data);
    else unreadable++;
  }
  return { ev: mergeHeartbeats(bodies), unreadable };
}

export type FinalizeOutcome = 'finalized' | 'retry_later' | 'already';

export async function finalizeSession(deps: Deps, s: SessionRow): Promise<FinalizeOutcome> {
  if (s.finalized_at) return 'already';
  const uploads = await deps.db.uploads(s.id);
  const shot3 = uploads.find((u) => u.kind === 'screenshot' && u.idx === 3);
  const shot2 = uploads.find((u) => u.kind === 'screenshot' && u.idx === 2);
  const title = (await deps.db.gameTitle(s.game_id)) ?? s.game_slug;

  let score: number | null = null;
  let score2: number | null = null;
  let scoreRaw: string | null = null;
  let readerFailed = false;
  if (shot3 && deps.reader) {
    const png = await deps.storage.get(BUCKETS.screenshots, shot3.path);
    if (png) {
      try {
        const r = await deps.reader.read(png, title);
        score = r.score;
        scoreRaw = r.raw;
        if (deps.env.readShot2 && shot2) {
          const png2 = await deps.storage.get(BUCKETS.screenshots, shot2.path);
          if (png2) score2 = (await deps.reader.read(png2, title)).score;
        }
      } catch (e) {
        if (s.finalize_attempts < READER_ATTEMPTS) {
          deps.log('reader_retry', { session: s.id, attempt: s.finalize_attempts, error: String(e) });
          return 'retry_later';
        }
        readerFailed = true;
        scoreRaw = `reader unavailable: ${String(e).slice(0, 200)}`;
      }
    }
  }

  const { ev, unreadable } = await loadEvidence(deps, s);
  const rules = await deps.db.rulesFor(s.platform, s.game_id);
  const result = evaluate(ev, {
    durationMs: s.duration_seconds * 1000,
    hasFinalShot: !!shot3,
    score,
    score2,
    pageVersion: s.page_version,
    pageVersions: await deps.db.pageVersions(),
  }, rules);

  const reasons = [...result.reasons];
  if (shot3 && score === null) reasons.push(readerFailed ? 'SCORE_READER_UNAVAILABLE' : 'SCORE_UNREADABLE');
  const summary = {
    heartbeats: ev.heartbeats,
    unreadableChunks: unreadable,
    inputs: ev.inputs.length,
    touches: ev.touches.length,
    frames: ev.frames.length,
    blocked: ev.blocked,
    speedResets: ev.speedResets,
    focusEvents: ev.focus.length,
    errors: ev.errors.slice(0, 10),
    hello: ev.hello,
    end: ev.end,
    inputSources: ev.inputs.reduce<Record<string, number>>((acc, e) => ((acc[e.s] = (acc[e.s] ?? 0) + 1), acc), {}),
  };
  await deps.db.finalize({
    sessionId: s.id,
    score,
    scoreRaw,
    verdict: result.verdict,
    eligible: result.eligible,
    reasons,
    ruleResults: result.results,
    telemetrySummary: summary,
  });
  deps.log('finalized', { session: s.id, verdict: result.verdict, eligible: result.eligible, reasons });
  return 'finalized';
}

/** Cron entry: finalizes due sessions, a few at a time. */
export async function finalizeDue(deps: Deps, limit = 10): Promise<Record<FinalizeOutcome | 'failed', number>> {
  const out = { finalized: 0, retry_later: 0, already: 0, failed: 0 };
  for (const s of await deps.db.claimDue(limit)) {
    try {
      out[await finalizeSession(deps, s)]++;
    } catch (e) {
      out.failed++;
      deps.log('finalize_failed', { session: s.id, error: String(e) });
    }
  }
  return out;
}
