// Heartbeat payload validation and merging (FR-101). Pure: no Deno or network APIs, so it is unit tested.
// Message shapes: docs/bridge-contract.md section 4. Everything here comes from the phone and is untrusted.
import { z } from 'zod';

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const MS_MAX = 4_000_000; // page clock never exceeds about an hour

export const InputEvent = z.object({ t: int(0, MS_MAX), p: int(0, 3), i: int(0, 29), s: z.enum(['touch', 'key', 'pad', 'overlay']) });
export const TouchEvent = z.object({
  t: int(0, MS_MAX),
  e: z.enum(['s', 'e']),
  id: int(-1, 1000),
  x: num(-10_000, 10_000),
  y: num(-10_000, 10_000),
  r: num(0, 10_000).nullable(),
  f: num(0, 100).nullable(),
  tr: z.union([z.literal(0), z.literal(1)]),
});
export const FrameSample = z.object({
  frame: num(0, 1e9).nullable(),
  raf: num(0, 1e9),
  perf: num(0, 1e10),
  wall: num(0, 1e14),
  hidden: z.union([z.literal(0), z.literal(1)]),
});

const PageMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ac_input_batch'), events: z.array(InputEvent).max(200), total: int(0, 1_000_000) }),
  z.object({ type: z.literal('ac_touch_batch'), events: z.array(TouchEvent).max(200), total: int(0, 1_000_000) }),
  FrameSample.extend({ type: z.literal('ac_frame') }),
  z.object({ type: z.literal('ac_blocked_input'), index: int(-1, 29), fn: z.string().max(32).optional(), t: int(0, MS_MAX) }),
  z.object({ type: z.literal('ac_speed_reset'), count: int(0, 10), t: int(0, MS_MAX) }),
  z.object({
    type: z.literal('ac_hello'),
    pageVersion: z.string().max(32),
    ejsVersion: z.string().max(16),
    platform: z.string().max(16),
    contest: z.boolean(),
    virtualGamepad: z.boolean(),
    wasm: z.boolean(),
    captureStream: z.boolean(),
    mediaRecorder: z.boolean(),
    webm: z.boolean(),
    mp4: z.boolean(),
    wrapped: z.boolean(),
    touchPoints: int(0, 100),
  }),
  z.object({
    type: z.literal('ac_session_end'),
    inputs: int(0, 1_000_000), touches: int(0, 1_000_000), blocked: int(0, 1_000_000), speedResets: int(0, 1_000_000),
    overlay: int(0, 1_000_000), frame: num(0, 1e9).nullable(), raf: num(0, 1e9), perf: num(0, 1e10), wall: num(0, 1e14),
  }),
  z.object({ type: z.literal('ac_recording_ready'), bytes: int(0, 500_000_000), mime: z.string().max(32) }),
  z.object({ type: z.literal('ac_error'), code: z.string().max(64), message: z.string().max(200) }),
]);

export const FocusEvent = z.object({ t: num(0, 1e14), state: z.enum(['active', 'inactive', 'background']) });

/** Body of one heartbeat, as the app sends it. */
export const HeartbeatBody = z.object({
  seq: int(0, 399),
  page: z.array(PageMessage).max(400),
  app: z.object({ focus: z.array(FocusEvent).max(200).default([]) }).default({ focus: [] }),
});

export type InputEvent = z.infer<typeof InputEvent>;
export type TouchEvent = z.infer<typeof TouchEvent>;
export type FrameSample = z.infer<typeof FrameSample>;
export type FocusEvent = z.infer<typeof FocusEvent>;
export type HeartbeatBody = z.infer<typeof HeartbeatBody>;
type PageMessage = z.infer<typeof PageMessage>;
type Hello = Extract<PageMessage, { type: 'ac_hello' }>;
type SessionEnd = Extract<PageMessage, { type: 'ac_session_end' }>;

export interface Evidence {
  heartbeats: number;
  inputs: InputEvent[];
  touches: TouchEvent[];
  frames: FrameSample[];
  blocked: number;
  speedResets: number;
  focus: FocusEvent[];
  errors: { code: string; message: string }[];
  hello: Hello | null;
  end: SessionEnd | null;
}

export const MAX_EVENTS = 5000;

export function emptyEvidence(): Evidence {
  return { heartbeats: 0, inputs: [], touches: [], frames: [], blocked: 0, speedResets: 0, focus: [], errors: [], hello: null, end: null };
}

/** Folds heartbeats (in any order) into one evidence object. Caps match the play page's own caps. */
export function mergeHeartbeats(bodies: HeartbeatBody[]): Evidence {
  const ev = emptyEvidence();
  for (const hb of [...bodies].sort((a, b) => a.seq - b.seq)) {
    ev.heartbeats++;
    for (const m of hb.page) {
      switch (m.type) {
        case 'ac_input_batch':
          for (const e of m.events) if (ev.inputs.length < MAX_EVENTS) ev.inputs.push(e);
          break;
        case 'ac_touch_batch':
          for (const e of m.events) if (ev.touches.length < MAX_EVENTS) ev.touches.push(e);
          break;
        case 'ac_frame':
          if (ev.frames.length < 2000) ev.frames.push({ frame: m.frame, raf: m.raf, perf: m.perf, wall: m.wall, hidden: m.hidden });
          break;
        case 'ac_blocked_input':
          ev.blocked++;
          break;
        case 'ac_speed_reset':
          ev.speedResets += m.count;
          break;
        case 'ac_hello':
          ev.hello ??= m;
          break;
        case 'ac_session_end':
          ev.end ??= m;
          break;
        case 'ac_error':
          if (ev.errors.length < 50) ev.errors.push({ code: m.code, message: m.message });
          break;
        case 'ac_recording_ready':
          break;
      }
    }
    for (const f of hb.app.focus) if (ev.focus.length < 400) ev.focus.push(f);
  }
  ev.inputs.sort((a, b) => a.t - b.t);
  ev.touches.sort((a, b) => a.t - b.t);
  ev.frames.sort((a, b) => a.perf - b.perf);
  ev.focus.sort((a, b) => a.t - b.t);
  return ev;
}

/** Small per-heartbeat summary stored in mobile.telemetry_chunks.summary (counts only). */
export function summarize(hb: HeartbeatBody): Record<string, number> {
  const s = { inputs: 0, touches: 0, frames: 0, blocked: 0, speedResets: 0, focus: hb.app.focus.length, errors: 0 };
  for (const m of hb.page) {
    if (m.type === 'ac_input_batch') s.inputs += m.events.length;
    else if (m.type === 'ac_touch_batch') s.touches += m.events.length;
    else if (m.type === 'ac_frame') s.frames++;
    else if (m.type === 'ac_blocked_input') s.blocked++;
    else if (m.type === 'ac_speed_reset') s.speedResets += m.count;
    else if (m.type === 'ac_error') s.errors++;
  }
  return s;
}
