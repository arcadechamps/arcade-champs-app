// FR-101 (heartbeat validation and merge) and FR-103 (score normalisation, reader errors).
import { assert, assertEquals, assertRejects } from './assert.ts';
import { HeartbeatBody, mergeHeartbeats, summarize } from '../_shared/telemetry.ts';
import { isPng, normalizeScore, readScore, ReaderUnavailable } from '../_shared/score.ts';

// The example messages Danjuma's fixture holds (src/bridge/fixtures/playPage.ts), as the page posts them.
const page = [
  { type: 'ac_input_batch', events: [{ t: 1520, p: 0, i: 8, s: 'touch' }], total: 1 },
  { type: 'ac_touch_batch', events: [{ t: 1510, e: 's', id: 0, x: 120, y: 300, r: 11.5, f: 0.42, tr: 1 }], total: 1 },
  { type: 'ac_frame', frame: 7200, raf: 7195, perf: 121000, wall: 1700000121000, hidden: 0 },
  { type: 'ac_blocked_input', index: 27, t: 40000 },
  { type: 'ac_blocked_input', index: -1, fn: 'quickSave', t: 40100 },
  { type: 'ac_speed_reset', count: 1, t: 41000 },
  {
    type: 'ac_hello', pageVersion: 'play-1.0.1', ejsVersion: '4.2.3', platform: 'android', contest: true, virtualGamepad: true,
    wasm: true, captureStream: true, mediaRecorder: true, webm: true, mp4: false, wrapped: true, touchPoints: 5,
  },
  { type: 'ac_session_end', inputs: 812, touches: 1630, blocked: 0, speedResets: 0, overlay: 0, frame: 36010, raf: 35990, perf: 601000, wall: 1700000601000 },
  { type: 'ac_recording_ready', bytes: 14200000, mime: 'video/webm' },
  { type: 'ac_error', code: 'rom_failed', message: 'ROM 404' },
];

Deno.test('every message the play page sends passes validation', () => {
  const r = HeartbeatBody.safeParse({ seq: 0, page, app: { focus: [{ t: 1, state: 'background' }] } });
  assert(r.success, JSON.stringify(r.success ? '' : r.error.issues));
});

Deno.test('unknown message types, out-of-range values and oversize batches are refused', () => {
  assert(!HeartbeatBody.safeParse({ seq: 0, page: [{ type: 'keyboard-event' }] }).success);
  assert(!HeartbeatBody.safeParse({ seq: 0, page: [{ type: 'ac_input_batch', events: [{ t: 1, p: 0, i: 30, s: 'touch' }], total: 1 }] }).success);
  const big = Array.from({ length: 201 }, (_, k) => ({ t: k, p: 0, i: 0, s: 'touch' }));
  assert(!HeartbeatBody.safeParse({ seq: 0, page: [{ type: 'ac_input_batch', events: big, total: 201 }] }).success);
  assert(!HeartbeatBody.safeParse({ seq: 400, page: [] }).success);
});

Deno.test('app focus defaults to empty', () => {
  const r = HeartbeatBody.parse({ seq: 3, page: [] });
  assertEquals(r.app.focus, []);
});

Deno.test('heartbeats merge in seq order whatever order they are read in, and summaries count', () => {
  const a = HeartbeatBody.parse({ seq: 1, page: [{ type: 'ac_input_batch', events: [{ t: 900, p: 0, i: 1, s: 'key' }], total: 2 }] });
  const b = HeartbeatBody.parse({ seq: 0, page });
  const ev = mergeHeartbeats([a, b]);
  assertEquals(ev.heartbeats, 2);
  assertEquals(ev.inputs.map((e) => e.t), [900, 1520]);
  assertEquals([ev.blocked, ev.speedResets, ev.hello?.pageVersion, ev.end?.inputs], [2, 1, 'play-1.0.1', 812]);
  assertEquals(summarize(b), { inputs: 1, touches: 1, frames: 1, blocked: 2, speedResets: 1, focus: 0, errors: 1 });
});

Deno.test('score normalisation follows the website: failed reads are null, never 0', () => {
  assertEquals(normalizeScore('4200'), 4200);
  assertEquals(normalizeScore('"4200"'), 4200);
  assertEquals(normalizeScore('{"score": 12}'), 12);
  assertEquals(normalizeScore('{"score": "12"}'), 12);
  assertEquals(normalizeScore('"Error to fetch score"'), null);
  assertEquals(normalizeScore('{"message": "Empty or Wrong Image"}'), null);
  assertEquals(normalizeScore('-5'), null);
  assertEquals(normalizeScore(''), null);
  assertEquals(normalizeScore('not json'), null);
});

Deno.test('the reader sends the same form fields as the website plus the secret header', async () => {
  let seen: { headers: Headers; form: FormData } | null = null;
  const fetchFn = (async (_url: string, init: RequestInit) => {
    seen = { headers: new Headers(init.headers), form: init.body as FormData };
    return new Response('"777"');
  }) as unknown as typeof fetch;
  const r = await readScore({ url: 'https://n8n.example/hook', secret: 's3', fetchFn }, new Uint8Array(600), 'Donkey Kong');
  assertEquals(r.score, 777);
  assertEquals(seen!.headers.get('x-mobile-secret'), 's3');
  assertEquals(seen!.form.get('gamename'), 'Donkey Kong');
  assert(seen!.form.get('data') instanceof Blob);
});

Deno.test('reader HTTP errors and network failures become ReaderUnavailable (retried later)', async () => {
  const fail = (async () => new Response('busy', { status: 503 })) as unknown as typeof fetch;
  await assertRejects(() => readScore({ url: 'x', secret: 's', fetchFn: fail }, new Uint8Array(1), 'g'), ReaderUnavailable);
  const down = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
  await assertRejects(() => readScore({ url: 'x', secret: 's', fetchFn: down }, new Uint8Array(1), 'g'), ReaderUnavailable);
});

Deno.test('only real PNGs between 500 bytes and 3 MB are accepted', () => {
  const png = new Uint8Array(600);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert(isPng(png));
  assert(!isPng(png.slice(0, 400)));
  assert(!isPng(new Uint8Array(600)));
});
