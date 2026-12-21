# Play page bridge contract (v1)

Version 1.0 · 21 Dec 2026 · Owners: Hamza (play page, backend), Danjuma (app, shim)
Traces to: spec FR-090 to FR-097, plan section 3.6, ADR-010. Test: `src/bridge/playPage.test.ts`.

This file is the agreement between `play-page/` (the page that runs EmulatorJS inside the WebView) and the
app (`src/bridge/shim.ts`, `src/bridge/messages.ts`, `src/play/usePlaySession.ts`). If either side changes a
message, it changes this file and the fixture `src/bridge/fixtures/playPage.ts` in the same commit.

## 1. Why a separate play page

The website's `public/game-frame.html` belongs to the website and is not changed for the app. Depending on it
also means the app breaks whenever the website changes it, and it carries the website's analytics tag and the
moving `stable` EmulatorJS build. `play-page/` is our own copy of the frame's behaviour, plus contest lockdown
and anti-cheat telemetry, with EmulatorJS pinned to 4.2.3.

## 2. Transport

- Page to app: always `window.parent.postMessage(message, '*')`. The page is the WebView's top page, so
  `parent === window`; the shim (injected before load) listens on `window` and forwards what it recognises
  to the app in its v1 envelope. The page never calls `ReactNativeWebView.postMessage` itself.
- App to page: the shim re-dispatches `CAPTURE_SCREENSHOT` and `END_SESSION_PAUSE` as `window` message
  events, exactly as it does for the website frame. The page also accepts JSON strings and messages posted on
  `document` (Android React Native).
- Overlay input (Stage 2): the shim dispatches `KeyboardEvent`s on `document` with `__synthetic = true`. The
  page maps them through EmulatorJS's control table into `simulateInput` (EmulatorJS listens on its own parent
  element, so a key event on `document` would never reach the game).
- No message ever carries a token or key (constitution Art. VI.4).

## 3. Messages kept from the website frame (shim already handles these)

| type | fields | when |
|---|---|---|
| `emulator_game_start` | none | once, when EmulatorJS fires `start` |
| `emulator_screenshot` | `data` (PNG data URL, at least 500 chars), `index` 1, 2 or 3 | after `CAPTURE_SCREENSHOT` or 2 s after `END_SESSION_PAUSE`; 3 s debounce |

The page does **not** send `keyboard-event` or `gamepad-event`. Inputs are counted once, in the page, from
`simulateInput` (spec Q5, answered 21 Dec 2026), and reported in `ac_input_batch`.

## 4. New messages (`ac_*`)

The shim currently ignores these. Translation into envelope types plus zod schemas is the app side's task
(T-75). Field names are short on purpose (NFR-004).

| type | fields | rate |
|---|---|---|
| `ac_input_batch` | `events[]`: `t` ms since game start, `p` player, `i` EmulatorJS input index, `s` source `touch`, `key`, `pad` or `overlay`; `total` presses so far | every 500 ms when not empty, at most 200 events per message |
| `ac_touch_batch` | `events[]`: `t`, `e` `s` (start) or `e` (end), `id`, `x`, `y` (CSS px), `r` radius or null, `f` force or null, `tr` 1 if trusted; `total` | every 500 ms when not empty, at most 200 events |
| `ac_frame` | `frame` emulator frame number or null, `raf` animation-frame ticks, `perf` ms, `wall` epoch ms, `hidden` 0 or 1 | every 2 s until the end |
| `ac_blocked_input` | `index` (24 to 29, or -1 for a direct call), `fn` name of the blocked function when index is -1, `t` | on each blocked attempt |
| `ac_speed_reset` | `count`, `t` | when the watchdog switches fast forward or slow motion back off |
| `ac_hello` | `pageVersion`, `ejsVersion`, `platform`, `contest`, `virtualGamepad`, `wasm`, `captureStream`, `mediaRecorder`, `webm`, `mp4`, `wrapped`, `touchPoints` | once, 1.5 s after game start |
| `ac_session_end` | `inputs`, `touches`, `blocked`, `speedResets`, `overlay`, `frame`, `raf`, `perf`, `wall` | once, at `END_SESSION_PAUSE` |
| `ac_recording_ready` | `bytes`, `mime` | when `rec=1` and the recording stops |
| `ac_error` | `code`, `message` (max 200 chars) | on a page failure |

Caps: at most 5000 input and 5000 touch events per session; every message except `emulator_screenshot` stays
under 16 KB.

These are evidence for the server, not decisions. The page cannot be trusted (it runs on the player's phone),
so the server re-checks everything it can against its own clock (spec FR-100 onward).

## 5. URL parameters

| param | meaning |
|---|---|
| `rom` | https URL of the ROM (public `game-roms` bucket). Required. Non-https is refused. |
| `core` | EmulatorJS core. Required. |
| `title`, `fileName`, `bios` | as the website frame. `bios` must be https. |
| `platform` | `android` or `ios` (the app sets it from `Platform.OS`). |
| `mode` | `contest` (default) or `free`. Free unlocks the settings menu and special inputs, for practice only. |
| `vgamepad` | `0` hides EmulatorJS's touch gamepad (Stage 2, spec D8). |
| `rec` | `1` records gameplay in the page (upload arrives with the server functions, FR-104). |

## 6. Contest lockdown done by the page

- EmulatorJS pinned to `https://cdn.emulatorjs.org/4.2.3/data/`. Upgrading means re-checking every item below
  against the new source and bumping `PAGE_VERSION`.
- `EJS_disableLocalStorage = true`: settings, control maps and cheats saved earlier are not loaded.
- Fast forward, slow motion and rewind default to disabled; a 1 s watchdog switches fast forward and slow
  motion back off and reports it.
- Inputs 24 to 29 (quick save, quick load, slot, fast forward, rewind, slow motion) are blocked; direct calls
  to `quickSave`, `quickLoad`, `loadState` and `setCheat` are blocked.
- Settings, cache manager, context menu, save and load buttons hidden.
- After `END_SESSION_PAUSE`: the emulator is paused, every input (touch, key, pad, overlay) is dropped, and
  `navigator.getGamepads()` returns nothing.

## 7. What the app side needs to do (Danjuma)

1. Point `EXPO_PUBLIC_PLAY_BASE_URL` at the play page host and add that origin to the allowlist. The host
   serves the page at `/game-frame.html` too (`play-page/_redirects`), so `buildFrameUrl` keeps working; add
   `platform` to the query.
2. Keep using `emulator_game_start` and `emulator_screenshot` as today. Nothing else changes for a practice
   session.
3. Add envelope types and zod schemas for the `ac_*` messages, forward them, and stop counting raw
   `touchstart` as inputs (use `ac_input_batch` totals).
4. Keep injecting the shim; its frame-rate and touch-delay measurements are still wanted.

## 8. Change rules

- Add fields, never rename or remove them without bumping the contract version here and in `PAGE_VERSION`.
- The server will accept a list of known page versions (rule `PAGE_VERSION`, plan section 3.7), so an old
  page keeps working until it is retired on purpose.
