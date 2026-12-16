// Implements: FR-030, FR-032, FR-033 (frame mode). Mirrors ContestPlay.tsx's calls to Supabase.
import { getEnv } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { normalizeScoreResponse, type ScoreResult } from './scoreReader';
import { dataUrlToBase64, withRetry } from './screenshots';

export async function createSessionRow(args: {
  sessionId: string;
  userId: string;
  contestId: string;
  gameId: string;
  durationSec: number;
}): Promise<void> {
  const { error } = await supabase.from('game_sessions').insert({
    session_id: args.sessionId,
    user_id: args.userId,
    contest_id: args.contestId,
    game_id: args.gameId,
    status: 'active',
    start_timestamp_ms: Date.now(),
    allowed_duration_seconds: args.durationSec,
  });
  if (error) throw new Error(`Could not create session: ${error.message}`);
}

function base64ToUint8(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function uploadScreenshotOnce(args: { sessionId: string; index: number; dataUrl: string; accessToken: string }): Promise<string> {
  const bytes = base64ToUint8(dataUrlToBase64(args.dataUrl));
  const form = new FormData();
  form.append('screenshot', new Blob([bytes], { type: 'image/png' }), `screenshot_${args.index}.png`);
  form.append('session_id', args.sessionId);
  form.append('index', String(args.index));

  const res = await fetch(`${getEnv().supabaseUrl}/functions/v1/upload-screenshot`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${args.accessToken}`, apikey: getEnv().supabaseAnonKey },
    body: form,
  });
  if (!res.ok) throw new Error(`upload-screenshot ${res.status}`);
  const json = (await res.json()) as { path?: string };
  return json.path ?? '';
}

export function uploadScreenshotWithRetry(args: Parameters<typeof uploadScreenshotOnce>[0]) {
  return withRetry(() => uploadScreenshotOnce(args), { attempts: 3, backoffMs: 500 });
}

/** Sends the final screenshot to the same score reader the website uses (frame mode only). */
export async function readScore(args: { dataUrl: string; gameName: string }): Promise<ScoreResult> {
  const url = getEnv().scoreReaderUrl;
  if (!url) throw new Error('EXPO_PUBLIC_SCORE_READER_URL is not set');
  const bytes = base64ToUint8(dataUrlToBase64(args.dataUrl));
  const form = new FormData();
  form.append('data', new Blob([bytes], { type: 'image/png' }), 'screenshot.png');
  form.append('gamename', args.gameName);
  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`score reader ${res.status}`);
  return normalizeScoreResponse(await res.text());
}

export async function finishSessionRow(sessionId: string, status: 'completed' | 'abandoned', score?: number): Promise<void> {
  await supabase
    .from('game_sessions')
    .update({
      status,
      ended_at: new Date().toISOString(),
      end_timestamp_ms: Date.now(),
      ...(score != null ? { score } : {}),
    })
    .eq('session_id', sessionId);
}
