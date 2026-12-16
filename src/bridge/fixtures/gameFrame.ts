// Messages exactly as public/game-frame.html (website repo) posts them to its parent.
// Source lines: emulator_game_start ~204/213, emulator_screenshot ~113, keyboard-event ~273, gamepad-event ~304.
// If the website changes these shapes, contract.test.ts fails (drift check) and plan section 3.2 needs review.

/** A PNG data URL longer than the frame's 500-character minimum. */
export const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo' + 'A'.repeat(600);

export const FRAME_MESSAGES = {
  gameStart: { type: 'emulator_game_start' },
  screenshot: (index: 1 | 2 | 3) => ({ type: 'emulator_screenshot', data: PNG_DATA_URL, index }),
  keyboard: {
    type: 'keyboard-event', key: 'z', code: 'KeyZ',
    shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, timestamp: 1_700_000_000_000,
  },
  gamepad: { type: 'gamepad-event', gamepadIndex: 0, button: 1, timestamp: 1_700_000_000_000 },
} as const;

/** Commands the parent page sends to the frame (the shim produces these from app commands). */
export const FRAME_COMMANDS = {
  capture: (index: 1 | 2 | 3) => ({ type: 'CAPTURE_SCREENSHOT', index }),
  endPause: { type: 'END_SESSION_PAUSE' },
} as const;

/** Strings the website frame must still contain for this contract to hold. */
export const FRAME_SOURCE_MARKERS = [
  "type: 'emulator_game_start'",
  "type: 'emulator_screenshot'",
  "type: 'keyboard-event'",
  "type: 'gamepad-event'",
  "'CAPTURE_SCREENSHOT'",
  "'END_SESSION_PAUSE'",
  "toDataURL('image/png')",
  'SCREENSHOT_DEBOUNCE_MS = 3000',
  'isTrusted',
] as const;
