// Implements: plan 3.2 (bridge contract v1). Everything from the WebView is untrusted (Art. VI.1).
import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;
/** Characters. Larger messages are dropped before parsing. */
export const MAX_MESSAGE_CHARS = 8 * 1024 * 1024;

const ScreenshotIndex = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const finite = (min: number, max: number) => z.number().finite().min(min).max(max);

/* ---------- page -> app ---------- */
const pageDefs = {
  'page:ready': z.strictObject({ emulatorCore: z.string().max(64), version: z.string().max(64), mode: z.enum(['frame', 'hosted']) }),
  'metrics:frame': z.strictObject({ fps: finite(0, 240), droppedFrames: finite(0, 100_000), maxGapMs: finite(0, 600_000) }),
  'metrics:input': z.strictObject({ delayMs: finite(0, 60_000), source: z.literal('touch') }),
  'screenshot:captured': z.strictObject({
    index: ScreenshotIndex,
    dataUrl: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, 'dataUrl must be a base64 PNG data URL'),
  }),
  'screenshot:taken': z.strictObject({ index: ScreenshotIndex, storagePath: z.string().max(512) }),
  'anticheat:focus': z.strictObject({ event: z.enum(['focus_lost', 'focus_gained']) }),
  'anticheat:verdict': z.strictObject({ status: z.enum(['clean', 'suspected', 'confirmed']), reasons: z.array(z.string().max(128)).max(50) }),
  'input:observed': z.strictObject({ kind: z.enum(['key', 'gamepad', 'touch', 'overlay']), count: finite(0, 1_000_000) }),
  error: z.strictObject({ code: z.string().max(64), message: z.string().max(1000) }),
} as const;

export type PageMessageType = keyof typeof pageDefs;
type PageMap = { [K in PageMessageType]: z.infer<(typeof pageDefs)[K]> };

export type PageMessage = {
  [K in PageMessageType]: { v: 1; type: K; sessionId: string | null; ts: number; payload: PageMap[K] };
}[PageMessageType];

const Envelope = z.object({
  v: z.literal(PROTOCOL_VERSION),
  type: z.string(),
  sessionId: z.string().max(100).nullable(),
  ts: z.number().finite(),
  payload: z.record(z.string(), z.unknown()),
});

export type ParseResult = { ok: true; message: PageMessage } | { ok: false; error: string };

export function parsePageMessage(raw: string): ParseResult {
  if (typeof raw !== 'string') return { ok: false, error: 'message is not a string' };
  if (raw.length > MAX_MESSAGE_CHARS) return { ok: false, error: 'message too large' };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'invalid json' };
  }
  const env = Envelope.safeParse(json);
  if (!env.success) return { ok: false, error: 'bad envelope: ' + env.error.issues[0]?.message };
  const def = (pageDefs as Record<string, z.ZodType>)[env.data.type];
  if (!def) return { ok: false, error: `unknown type: ${env.data.type}` };
  const payload = def.safeParse(env.data.payload);
  if (!payload.success) return { ok: false, error: `bad payload for ${env.data.type}: ${payload.error.issues[0]?.message}` };
  return { ok: true, message: { ...env.data, payload: payload.data } as PageMessage };
}

/* ---------- app -> page ---------- */
const appDefs = {
  'session:start': z.strictObject({ gameId: z.string().max(128), contestId: z.string().max(128).optional(), durationSec: z.number().int().positive().max(86_400) }),
  'app:state': z.strictObject({ state: z.enum(['active', 'inactive', 'background']) }),
  'screenshot:request': z.strictObject({ index: ScreenshotIndex }),
  'session:end': z.strictObject({ reason: z.enum(['completed', 'abandoned', 'error']) }),
  'input:press': z.strictObject({ button: z.string().max(16), key: z.string().max(16), code: z.string().max(24), keyCode: z.number().int().min(0).max(255), synthetic: z.literal(true) }),
  'input:release': z.strictObject({ button: z.string().max(16), key: z.string().max(16), code: z.string().max(24), keyCode: z.number().int().min(0).max(255), synthetic: z.literal(true) }),
  'config:set': z.strictObject({ metrics: z.boolean() }),
} as const;

export type AppMessageType = keyof typeof appDefs;
type AppMap = { [K in AppMessageType]: z.infer<(typeof appDefs)[K]> };
export type AppMessage<K extends AppMessageType = AppMessageType> = {
  v: 1;
  type: K;
  sessionId: string | null;
  ts: number;
  payload: AppMap[K];
};

export function buildAppMessage<K extends AppMessageType>(
  type: K,
  payload: AppMap[K],
  opts: { sessionId: string | null; ts: number },
): AppMessage<K> {
  const def = appDefs[type] as unknown as z.ZodType<AppMap[K]>;
  const parsed = def.parse(payload);
  return { v: PROTOCOL_VERSION, type, sessionId: opts.sessionId, ts: opts.ts, payload: parsed };
}
