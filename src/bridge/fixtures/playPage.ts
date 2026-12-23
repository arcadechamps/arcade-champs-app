// Messages that play-page/play.js posts with window.parent.postMessage (docs/bridge-contract.md).
// The first two keep the website frame's names so the shim's frame-mode translation keeps working unchanged.
// The ac_* types are new; the shim ignores them until it translates them (contract section 4, owner Danjuma).
import { PNG_DATA_URL } from './gameFrame';

export const PLAY_PAGE_MESSAGE_TYPES = [
  'emulator_game_start',
  'emulator_screenshot',
  'ac_input_batch',
  'ac_touch_batch',
  'ac_frame',
  'ac_blocked_input',
  'ac_speed_reset',
  'ac_hello',
  'ac_session_end',
  'ac_recording_ready',
  'ac_error',
] as const;

export type PlayPageMessageType = (typeof PLAY_PAGE_MESSAGE_TYPES)[number];

/** One example of each message, exactly as the page posts it. */
export const PLAY_PAGE_EXAMPLES: Record<PlayPageMessageType, Record<string, unknown>> = {
  emulator_game_start: { type: 'emulator_game_start' },
  emulator_screenshot: { type: 'emulator_screenshot', data: PNG_DATA_URL, index: 3 },
  ac_input_batch: { type: 'ac_input_batch', events: [{ t: 1520, p: 0, i: 8, s: 'touch' }], total: 1 },
  ac_touch_batch: {
    type: 'ac_touch_batch',
    events: [{ t: 1510, e: 's', id: 0, x: 120, y: 300, r: 11.5, f: 0.42, tr: 1 }],
    total: 1,
  },
  ac_frame: { type: 'ac_frame', frame: 7200, raf: 7195, perf: 121_000, wall: 1_700_000_121_000, hidden: 0 },
  ac_blocked_input: { type: 'ac_blocked_input', index: 27, t: 40_000 },
  ac_speed_reset: { type: 'ac_speed_reset', count: 1, t: 41_000 },
  ac_hello: {
    type: 'ac_hello', pageVersion: 'play-1.0.1', ejsVersion: '4.2.3', platform: 'android', contest: true,
    virtualGamepad: true, wasm: true, captureStream: true, mediaRecorder: true, webm: true, mp4: false,
    wrapped: true, touchPoints: 5,
  },
  ac_session_end: {
    type: 'ac_session_end', inputs: 812, touches: 1630, blocked: 0, speedResets: 0, overlay: 0,
    frame: 36_010, raf: 35_990, perf: 601_000, wall: 1_700_000_601_000,
  },
  ac_recording_ready: { type: 'ac_recording_ready', bytes: 14_200_000, mime: 'video/webm' },
  ac_error: { type: 'ac_error', code: 'rom_failed', message: 'ROM 404' },
};
