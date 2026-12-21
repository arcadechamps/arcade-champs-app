# Arcade Champs Mobile: Phase 1 Implementation Plan

Version 0.2 · 15 Dec 2026 · Implements [spec.md](spec.md) · Governed by [constitution.md](constitution.md)

This file says HOW. Requirement IDs refer to `spec.md`.

---

## 1. Technical context

| Item | Choice |
|---|---|
| Framework | Expo SDK 58 (React Native 0.88, React 19.3), managed workflow, development build (`expo-dev-client`) |
| Language | TypeScript 6, `strict: true` |
| Routing | Expo Router, routes in `src/app/` (SDK 58 template) |
| Backend | Existing Supabase project (auth, `games`, `game_sessions`, `upload-screenshot`) |
| Emulator host | `react-native-webview` loading the website's pages |
| Validation | `zod` for every page-to-app message and for stored logs |
| Tests | `jest` with `jest-expo` for pure logic; device test plan for the rest |
| Build | EAS cloud builds (the dev machine is Windows, so iOS cannot be built locally) |
| Target | Android first, iOS second (spec Q2) |

New dependencies (constitution Art. VIII, each justified):

| Package | Why |
|---|---|
| react-native-webview | Hosts EmulatorJS (FR-010, FR-014) |
| expo-screen-orientation | Landscape lock (FR-010) |
| expo-keep-awake | Screen on (FR-011) |
| expo-haptics | Overlay feedback (FR-021) |
| expo-battery, expo-device | Battery and device facts (FR-052, FR-053) |
| expo-dev-client | Development build, Expo Go cannot host this reliably |
| expo-file-system, expo-sharing | Write and share `SessionLog` (FR-054) |
| @supabase/supabase-js, @react-native-async-storage/async-storage, react-native-url-polyfill | Auth and data (FR-001), same project as web |
| zod | Schema validation at the trust boundary (Art. VI) |
| expo-web-browser | Already in template; used for system-browser fallback (FR-061) |

## 2. What the website actually does (verified in the web repo, 15 Dec 2026)

These findings shaped the design. They correct assumptions in the v0.1 draft.

1. `public/game-frame.html` is a thin EmulatorJS page. It loads the ROM, starts the core, and talks to its
   parent with `window.parent.postMessage`: `emulator_game_start`, `emulator_screenshot {data, index}`,
   `keyboard-event`, `gamepad-event`. It accepts `CAPTURE_SCREENSHOT {index}` and `END_SESSION_PAUSE`.
2. Everything else is in the parent React page. `ContestPlay.tsx` creates the `game_sessions` row, runs the
   countdown, asks for screenshots at T-15 (index 1), T-10 (index 2) and the end (index 3), uploads them
   to `upload-screenshot`, and calls the score reader. `useAntiCheat.ts` loads the WASM engine
   (`arcade_core.js`), listens to `visibilitychange`, `blur`, `focus` on the parent window, and counts
   `keyboard-event` messages as inputs.
3. In a top-level WebView `window.parent === window`, so the frame's messages arrive on its own window.
   A small injected shim can therefore see them and forward them to React Native.
4. The anti-cheat counts keyboard events. Touch input from the EmulatorJS virtual gamepad produces none,
   so touch play would look like zero inputs (spec FR-041). Per-game limits live in `GAME_CONFIGS`
   (for example, Out Run: max 15 actions per second, 3 focus losses).
5. `upload-screenshot` needs a Bearer token, takes multipart `screenshot`, `session_id`, `index`, and
   updates the existing `game_sessions` row. It does not read the score. The score reader is a separate
   webhook the parent page calls with the image and game name.
6. `game_sessions.contest_id` is not nullable, so test sessions need a test contest (spec D1).
7. The web Supabase client keeps its session in `localStorage`, so a hosted page needs the session placed
   there before it loads (ADR-003).
8. After session end the frame blocks only trusted keyboard events (`evt.isTrusted`). Synthetic events
   from a native overlay would pass. That is a fairness risk (spec FR-042, risk R3).

## 3. Architecture

```
┌────────────────────────── Phone ──────────────────────────┐
│ Expo app                                                  │
│  src/app/*  screens: game list, play, sign-up check       │
│  ├─ session/   create row, schedule, upload, score read   │
│  ├─ bridge/    zod schemas · shim · command builders      │
│  ├─ controls/  layouts · overlay (Stage 2)                │
│  └─ metrics/   summary maths · SessionLog · export        │
│            ▲ postMessage / injectJavaScript ▼             │
│  WebView ── shim (injected before load)                   │
│    mode frame : /game-frame.html?rom=...&core=...         │
│    mode hosted: /m/play/:slug?contest=...   (Hamza, D3)   │
└───────────────┬───────────────────────────────────────────┘
                │ HTTPS
   www.arcadechamps.com (Vercel) · Supabase · score reader
```

### 3.1 Play modes (ADR-003)

| | Frame mode | Hosted mode |
|---|---|---|
| Page loaded | `/game-frame.html` (exists today) | `/m/play/:slug` (new, Hamza D3) |
| Who creates the session row | App | Page |
| Who schedules screenshots | App (T-15, T-10, end) | Page |
| Who uploads and reads score | App | Page |
| Anti-cheat engine | Not present | Page, unchanged |
| What it proves | G1, G2, G3 (performance, capture) | G4 (parity), G5 as well |
| Available | Week 1 | After D3 |

Frame mode lets measurement start in week 1 with zero backend work. It is not a scored-play path.
FR-040 to FR-044 are only fully testable in hosted mode. In frame mode the shim logs focus events so
they can be compared.

### 3.2 Bridge contract (v1)

Envelope for every message in either direction:

```ts
{ v: 1, type: string, sessionId: string | null, ts: number /* ms epoch */, payload: object }
```

Page to app (all validated by zod, unknown types are dropped and logged):

| type | payload | Notes |
|---|---|---|
| `page:ready` | `{ emulatorCore, version, mode }` | Frame mode: translated from `emulator_game_start` |
| `metrics:frame` | `{ fps, droppedFrames, maxGapMs }` | 1 per second |
| `metrics:input` | `{ delayMs, source: 'touch' }` | Touch to next frame callback |
| `screenshot:captured` | `{ index, dataUrl }` | Frame mode; translated from `emulator_screenshot` |
| `screenshot:taken` | `{ index, storagePath }` | Hosted mode; page uploaded it |
| `anticheat:focus` | `{ event: 'focus_lost' \| 'focus_gained' }` | Observed or caused by `app:state` |
| `anticheat:verdict` | `{ status: 'clean' \| 'suspected' \| 'confirmed', reasons: string[] }` | Hosted mode |
| `input:observed` | `{ kind: 'key' \| 'gamepad' \| 'touch' \| 'overlay', count }` | Counts only, for FR-041 audit |
| `error` | `{ code, message }` | Any page failure |

App to page (built from fixed templates, never from page text):

| type | payload |
|---|---|
| `session:start` | `{ gameId, contestId?, durationSec }` |
| `app:state` | `{ state: 'active' \| 'inactive' \| 'background' }` |
| `screenshot:request` | `{ index }` (frame mode: maps to `CAPTURE_SCREENSHOT`) |
| `session:end` | `{ reason: 'completed' \| 'abandoned' \| 'error' }` (frame mode: `END_SESSION_PAUSE`) |
| `input:press`, `input:release` | `{ button, key, code, keyCode, synthetic: true }` |
| `config:set` | `{ metrics: boolean }` |

Delivery: app to page uses `injectJavaScript("window.__AC && window.__AC.receive(<json>); true;")`
with the JSON built by `JSON.stringify` of a validated object. Page to app uses
`window.ReactNativeWebView.postMessage(<json string>)`. No tokens ever cross the bridge (Art. VI.4).

### 3.3 Shim responsibilities (`src/bridge/shim.ts`)

Injected with `injectedJavaScriptBeforeContentLoaded`. It must stay small and have no network access.

1. Install `window.__AC` with `receive(msg)` and `send(type, payload)`.
2. Frame mode: listen on `window` for legacy messages from the frame and translate them
   (`emulator_game_start` to `page:ready`, `emulator_screenshot` to `screenshot:captured`,
   `keyboard-event` and `gamepad-event` to `input:observed`).
3. Run a `requestAnimationFrame` loop. Per second: frames counted, dropped frames (each gap over
   25 ms counts `round(gap / 16.7) - 1` drops), longest gap. Send `metrics:frame`.
4. On `touchstart` (capture, passive), store the timestamp; in the next animation frame send
   `metrics:input` with the difference.
5. On `app:state`, dispatch `blur`/`visibilitychange` equivalents so the page's existing listeners fire
   (hosted mode), and send `anticheat:focus`.
6. On `input:press` and `input:release`, dispatch `KeyboardEvent`s on `document`, marked with
   `__synthetic = true`, using the game's key map. Events after `session:end` are dropped inside the shim
   (FR-042). Hosted mode must also drop them in the page (D3).
7. Honour `config:set { metrics: false }` by stopping 3 and 4.

### 3.4 Session flow (frame mode)

1. Game list tap → `session/create`: insert `game_sessions` row (status `active`, test contest id,
   `allowed_duration_seconds`, `start_timestamp_ms`).
2. Play screen mounts: lock landscape, keep awake, start load timer, load URL.
3. `page:ready`: stop load timer, send `session:start`, start countdown.
4. At T-15 and T-10 send `screenshot:request`. At T-0 send `session:end`; the page pauses and returns a
   screenshot about two seconds later (index 3). Fallback after 2.5 s without reply, as the website does,
   is a recorded failure (the app cannot read the canvas directly).
5. For each `screenshot:captured`: convert data URL to a file, upload to `upload-screenshot` with retry
   (FR-032), log the result. After index 3: send the image to the score reader (FR-033).
6. Write `SessionLog` v1, show the summary, offer share, release orientation and keep-awake.

Hosted mode replaces steps 1, 4 and 5 with the page's own behaviour and listens for `screenshot:taken`
and `anticheat:verdict`.

### 3.5 `SessionLog` v1 (Art. X)

```ts
{
  version: 1,
  sessionId, startedAt, endedAt, endReason, // completed | abandoned | error | recovered
  device: { model, osName, osVersion, totalMemory, webViewVersion?, appVersion, sdk },
  config: { mode, controlStage, metricsOn, gameSlug, core, durationSec, baseUrl },
  timing: { tapToReadyMs, loadError? },
  battery: { startLevel, endLevel, startCharging, endCharging, startPowerSaver, endPowerSaver },
  frames: number[]            // fps per second
  drops: number[], maxGaps: number[],
  inputDelays: number[],      // ms
  focusEvents: [{ t, event, appState }],
  screenshots: [{ index, ok, attempts, bytes, flaggedBlank, storagePath? }],
  score: { reader?: number, error? },
  verdict?: { status, reasons },
  errors: [{ t, code, message }],
  summary: { avgFps, p1LowFps, stallsOver1s, delayP50, delayP95, batteryDeltaPct }
}
```

No email, name or token is stored (Art. VII.4).

### 3.6 Play page (FR-090 to FR-097, added 21 Dec 2026, owner Hamza)

`play-page/index.html` + `play-page/play.js`, deployed as a static site (Cloudflare Pages) on our own origin.
It reproduces the website frame's message contract and adds contest lockdown and telemetry. Details and every
message: [bridge-contract.md](bridge-contract.md). Facts it relies on, checked in EmulatorJS 4.2.3 source:
`GameManager.simulateInput` is the one input path; indexes 24 to 29 are the state and speed hotkeys; the
context menu calls `quickSave`/`quickLoad` directly; the keyboard listener sits on the emulator's parent
element; `EJS_disableLocalStorage` stops saved settings and cheats from loading.

### 3.7 Server-owned sessions (FR-100 to FR-105, planned, owner Hamza)

Edge Functions named `mobile-*` and a separate `mobile` schema in the shared Supabase project, with its own
migration runner (`backend/db/`). Website objects are read only. See `backend/README.md` for the safety rules.

### ADR-010. Our own play page, website untouched (21 Dec 2026, Hamza; pending Danjuma review)
Decision: the app loads `play-page/` instead of the website's `game-frame.html`. Consequence: the website is
never edited for the app, EmulatorJS is pinned, and the lockdown lives where the game runs. The app changes
only its base URL; `/game-frame.html` is served by the play page host too.

### ADR-011. Proposal: drop hosted mode (21 Dec 2026, Hamza; needs Danjuma's decision)
Hosted mode (`/m/play/:slug`, dependency D3) would need a new website route and token injection into the
website's storage. With FR-100 to FR-105 the server owns the session, score and verdict, so frame mode on the
play page gives the same fairness. Proposal: remove hosted mode and D3. Constitution Art. I.1 ("the app never
re-implements the engine") would need an amendment PR: the server re-implements the website engine's rules,
checked against the WASM with shared test vectors.

## 4. Project structure

```
arcade-champs-app/
  docs/            constitution.md · spec.md · plan.md · tasks.md · test-plan.md · results.md
  src/
    app/           Expo Router screens
      _layout.tsx        stack, configuration-error screen (no sign-in, spec Q8)
      index.tsx          game list, every active game (FR-003, FR-005)
      signup-check.tsx   sign-up in WebView + fallback (FR-060, FR-061)
      play/[slug].tsx    player (FR-010 to FR-018, FR-030 to FR-034)
    bridge/        messages.ts (zod) · shim.ts · commands.ts · url.ts · allowlist.ts
    controls/      layouts.ts · keymap.ts · placement.ts · touchTracker.ts · ControlsOverlay.tsx
    metrics/       stats.ts (pure maths) · sessionLog.ts · export.ts · deviceInfo.ts · useMetrics.ts
    session/       schedule.ts · sessionApi.ts · screenshots.ts · scoreReader.ts · appState.ts · recovery.ts · recoveryStore.ts
    play/          usePlaySession.ts (orchestration) · SetupCard.tsx · SummaryCard.tsx
    ui/            theme.ts · Button.tsx
    lib/           env.ts · supabase.ts · games.ts
  .env.example     placeholders only
  app.json         plugins and orientation
```

Template files that are not used (`explore.tsx`, animated icon, tabs, themed components, web-badge,
collapsible) are removed.

## 5. Decisions (ADRs)

### ADR-001. React Native with Expo
Context: decided at the 15 Dec kickoff. Decision: Expo managed workflow with dev client. Consequence:
the same TypeScript skills as the web team; native extras need config plugins or a dev build. Fallbacks
if the review says no-go: a PWA wrapper, Capacitor, or native shells around the same hosted page.
Rationale for those alternatives was not recorded at kickoff; to be added at the review.

### ADR-002. Hosted page first, bundled page deferred
Decision: the WebView loads the website. The bundled option is judged at the review using the load times
and offline need recorded in PM-7. Consequence: needs network; each web change deploys through Vercel.

### ADR-003. Two play modes, session shared by injection
Decision: `frame` and `hosted` as in 3.1, chosen by `EXPO_PUBLIC_PLAY_MODE`. In hosted mode the app
writes the Supabase session into the page's `localStorage` key (`sb-<project-ref>-auth-token`) using
`injectedJavaScriptBeforeContentLoaded`, not through a message. Consequence: the page's own auto-refresh
keeps the session alive; the app re-injects on each load; the token never travels over the bridge.

### ADR-004. Measure in the page, record in the app
Decision: frame rate and touch delay are measured by the injected shim inside the WebView; the app
stores them. Consequence: numbers describe what the page sees (animation-frame rate and callback delay),
not photons. The test plan adds video latency and a browser control to cover that gap (Art. III).

### ADR-005. Auth storage in AsyncStorage for Phase 1
Decision: use AsyncStorage as in the v0.1 spec because it is a test build with test accounts. Consequence:
tokens are not hardware-protected. Before any release a chunked SecureStore adapter replaces it (Supabase
sessions exceed SecureStore's size limit, so a plain swap does not work).

### ADR-006. Routes in `src/app/`
Decision: follow the SDK 58 template instead of the v0.1 layout (`app/`). Consequence: none functional.

### ADR-008. Own multi-touch tracking for the overlay
React Native touchables answer one finger at a time, which breaks FR-023 (three simultaneous touches). Decision: the overlay receives raw touches, hit-tests them against placed buttons (`placement.ts`, `touchTracker.ts`, both unit tested) and supports sliding between buttons. Consequence: touch coordinates are taken from `pageX/pageY` minus the overlay window offset; accuracy on each phone is checked in the device plan.

### ADR-007. Stage 2 overlay sends synthetic keyboard events
Decision: the overlay dispatches `KeyboardEvent`s that EmulatorJS already understands. Consequence:
events are untrusted (`isTrusted` false) and the frame's end-of-session block ignores them, so the shim
and the hosted page must drop them after end (FR-042). The page must also be able to tell overlay input
from keyboard input for audit (`input:observed.kind = 'overlay'`).

## 6. Constitution check

| # | Gate | Result |
|---|---|---|
| 1 | Anti-cheat, focus, input, screenshot parity | Pass for hosted mode; frame mode is explicitly not a scored path (3.1) |
| 2 | No money, no real contests, no store | Pass (test contest only, no wallet code) |
| 3 | Pass marks with method, sample, aggregation, control | Pass (spec 7, test-plan.md) |
| 4 | Emulator and anti-cheat owned by the web page | Pass; the app only wraps and observes |
| 5 | Tests first, device checks listed | Pass (tasks.md marks test-first tasks and device-pending items) |
| 6 | Schema-validated bridge, allowlisted navigation | Pass (`messages.ts`, `allowlist.ts`) |
| 7 | No secrets or personal data | Pass; `.env` ignored, placeholders in `.env.example` |
| 8 | Managed Expo, pinned, justified dependencies | Pass (section 1) |
| 9 | Requirement IDs, no open clarification on started work | Pass for build tasks; Q5 blocks hosted anti-cheat test, Q1 and Q7 block test week |
| 10 | Failed session leaves a log | Pass (`SessionLog` written on every end path) |

## 7. Complexity tracking

| Added complexity | Why it is needed | Simpler option rejected |
|---|---|---|
| Two play modes | Hosted route does not exist yet; waiting would idle weeks 1 to 3 | Wait for backend |
| Shim injected into the page | Only way to measure inside the WebView and to forward legacy messages | Modify the website for every probe |
| Synthetic-event overlay (Stage 2) | Layout, size and haptics under app control (spec section 4 of v0.1) | Only use the built-in gamepad |

## 8. Risks

| ID | Risk | Effect | Mitigation |
|---|---|---|---|
| R1 | Threaded cores need cross-origin isolation, unsupported or inconsistent in WebViews | Some cores fail or run slowly | Check in week 1 on each phone; record; use non-threaded cores if the site offers them |
| R2 | iOS WKWebView audio needs a user gesture | Silent start | PM-3 checks; the Play button counts as the gesture |
| R3 | Synthetic overlay input bypasses trusted-event checks | Fairness defect | FR-042, drop after end, mark synthetic, rate-check in the page |
| R4 | Touch input invisible to anti-cheat | False cheat flags or missed cheats | FR-041, Q5 answered before hosted anti-cheat test |
| R5 | EmulatorJS loads from a public CDN | Load time varies | Record in PM-7; consider pinning a version at the review |
| R6 | Windows build host cannot build iOS | iOS delayed | EAS cloud builds, D6, D7 |
| R7 | Metrics overhead changes results | Misleading numbers | FR-056 metrics-off comparison once per phone |
| R8 | WebView killed in background on low-RAM phones | Lost session | Log `recovered` on next start (FR-054) |
| R9 | Canvas screenshots blank on some GPUs | Score reader fails | FR-034 flags it; page already prefers direct canvas capture |
| R10 | Stage 2 needs the frame to hide EmulatorJS's own gamepad, and `game-frame.html` ignores `vgamepad=0` today | Two gamepads on screen | Spec D8; until delivered the tester turns the EmulatorJS gamepad off in its settings and notes it in the log |
| R11 | Extra buttons (for example Out Run's gear key) are not drawn by the overlay yet | Game feels incomplete in Stage 2 | Task T-33; Stage 1 covers those games meanwhile |

## 9. Test strategy

| Layer | What | Tooling | Gate |
|---|---|---|---|
| Unit | bridge schemas, shim translation, URL building, allowlist, control layouts and placement, touch tracker, key map, stats maths, session schedule, screenshot retry, log builder, recovery | jest + jest-expo, written first | every commit; global thresholds 90 percent lines, statements and functions, 80 percent branches (enforced in `package.json`) over pure modules. I/O adapters (`deviceInfo`, `saveLog`, `recoveryStore`, `sessionApi`) are excluded and covered by the device plan |
| Static | types, lint | `tsc --noEmit`, `expo lint` | every commit |
| Integration (app) | screens render, auth gate redirects, play screen sequence with a fake bridge | jest + @testing-library/react-native | before a phone test |
| Contract | frame page messages match schemas | recorded sample messages from `game-frame.html` as fixtures | when the web page changes |
| Device | PM-1 to PM-7, FR-043, FR-044, FR-060 | `test-plan.md` | test week |

See [test-plan.md](test-plan.md) for the device procedure and [results.md](results.md) for the template.

## 10. Configuration (`.env.example`)

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_PLAY_BASE_URL=https://www.arcadechamps.com
EXPO_PUBLIC_PLAY_MODE=frame            # frame | hosted
EXPO_PUBLIC_TEST_CONTEST_ID=           # from Hamza (D1)
EXPO_PUBLIC_TEST_GAME_SLUGS=           # comma list, from spec Q1
EXPO_PUBLIC_SCORE_READER_URL=          # same service the website uses
EXPO_PUBLIC_SESSION_SECONDS=900
```

Everything here is publishable. No service-role key, ever.

## 11. Menu redesign (FR-070 to FR-078, NFR-009)

Source: the eight Stitch HTML screens in `docs/design/`. The three uploaded images are out of scope (owner
decision, 17 Dec 2026). The HTML is read for layout, colour and type only. Nothing is ported from it; each
screen is built as React Native components. Play flow, bridge, metrics and anti-cheat code are not touched.

### 11.1 Screen map and routes

| Screen | Route (`src/app/`) | Shows | Reached from | Leaves to | Req |
|---|---|---|---|---|---|
| Splash | `index.tsx` (replaces the game list) | Placeholder logo, tagline, "Enter Arcade", "Browse Free Games" | App start | Onboarding if unseen, else dashboard | FR-071 |
| Onboarding (3 steps) | `onboarding.tsx` | Steps 01 to 03, Skip, Next, Start Playing | Splash, first launch only | Dashboard | FR-076 |
| Dashboard | `dashboard.tsx` | Play Now, popular games, sign-up check, recovery notice | Splash, onboarding, bottom bar "Home" | Free Play, play | FR-072 |
| Free Play | `free-play.tsx` | Search, game list, Play | Dashboard, splash, bottom bar "Free Play" | `play/[slug]` | FR-073 |
| Contests | `contests.tsx` (T-58, built) | Test cards, Entry disabled ("Not open yet") | Bottom bar | none in Phase 1 | FR-074 |
| Rankings (Live Leaderboard) | `rankings.tsx` (T-58, built) | Ranked list, marked TEST DATA | Bottom bar | none in Phase 1 | FR-075 |
| Play | `play/[slug].tsx` (unchanged) | Landscape WebView | Free Play | Back | FR-070 |

- Navigation: plain Stack routes plus a small bottom bar component (`src/ui/BottomNav.tsx`), with two items
  (Home, Free Play) for now. Contests and Rankings join the bar with the contest work (T-58). The v58 docs
  describe native tabs (`expo-router/native-tabs`) but do not cover a JavaScript tab layout, so no tabs API is
  relied on. The bar is 56 pt plus the bottom safe area. The play screen is outside the bar and stays
  landscape (FR-010).
- The game list moved from `index.tsx` to `free-play.tsx`, with the same FR-003 query and playable filter, and
  a title search (`lib/gameFilter.ts`).
- Login and sign-up check stay as they are, idle (FR-001, Q8). The sign-up check is reached from the dashboard.
- Route types are regenerated by the dev server (`typedRoutes`). Run `npx expo start` once after adding routes
  before running `npm run typecheck`.

### 11.2 Visual tokens

Stitch uses one palette across all eight screens. Values are taken from the HTML:

| Token | Value | Use |
|---|---|---|
| `surface` | `#12131E` | Page background |
| `surfaceContainer` | `#1A1B26` | Cards, tab bar |
| `onSurface` | `#E2E1F1` | Body text |
| `outline` | `#424754` | Borders, muted text |
| `accent` | `#FD56A7` | Primary action, focus |
| `amber` | `#F59E0B` | Live and featured markers |
| `errorContainer` | `#93000A` on `#FFDAD6` | Error text |

- Keep `good`, `bad` and `warn` from `src/ui/theme.ts` for the summary card pass marks (FR-055). Pass and
  fail also use a text label and icon, never colour alone.
- Fonts: Alata (headings), Instrument Sans (body), Spline Sans Mono (numbers and labels). Load with
  `expo-font` from TTF files in `assets/fonts/`. The files are under the SIL Open Font License; record that in
  `assets/fonts/LICENSE.txt`. This adds no npm dependency (Art. VIII.2).
- Icons: text labels only in Phase 1. `@expo/vector-icons` is not installed in this project, and adding it
  would be a new dependency that needs a justification (Art. VIII.2). Revisit when the Contests tab lands.
- Contrast: body text at least 4.5:1 and large text at least 3:1 against its background, tested in code (11.6).

### 11.3 Copy rule (ADR-009, proposed, pending Q11)

The Stitch copy names real prizes, dollar amounts, entry fees and paid contests. Phase 1 has no prize code and
legal review is parked (Art. II). Until Q11 is answered, every Phase 1 screen uses neutral copy: no "prize",
"win", "$", "entry fee", "paid", "real money" or "real" wording. Contests and Rankings are labelled "Coming
soon" and "Test data". The layout and colours still follow Stitch. A test (11.6) fails the build if a
forbidden word appears in a screen's text.

### 11.4 Sizes and touch

- Reference phone 390 by 844 pt. Test at 360 by 640, 390 by 844 and 430 by 932. No horizontal scroll.
- Every tappable element is at least 48 by 48 pt. The spec minimum is 44 pt (FR-078); 48 pt is the design
  target, chosen after the game-designer UI guidance for touch.
- Respect safe areas with `react-native-safe-area-context` (already installed) on every screen.
- Phase 1 menus are touch only. Gamepad and TV focus are out of scope; the game-designer checklist items for
  TV are marked not applicable in the test notes.
- Reduced motion: the onboarding slide transition is skipped when the OS asks for reduced motion.

### 11.5 State and data

- Dashboard and Free Play read the same FR-003 game list. No new query.
- Contests and Rankings read fixed fixtures in `src/ui/fixtures/`. Each fixture is marked TEST in the data and
  the screen. Nothing reads live results until a later requirement exists (FR-075).
- Onboarding "seen" flag: AsyncStorage key `onboarding.seen.v1`, read and written in try/catch. If storage
  fails, onboarding shows again; the app never crashes on it.
- Screens only send intents (go to a game, skip onboarding). They never write game or session data.

### 11.5a Shared game catalogue (FR-079 to FR-081, added 17 Dec 2026)

- `src/lib/catalog.ts` (pure, test-first): thumbnail URL builder (Supabase image render endpoint, `resize=cover`),
  top score per game, platform label from the core, freshness check, score formatting.
- `src/lib/catalogStore.ts`: one module-level store read with `useSyncExternalStore`. `loadCatalog()` shares one
  in-flight promise, hydrates from AsyncStorage key `catalog.v1`, then fetches games and top scores in parallel.
  Stale after 10 minutes. The splash starts the load, so later screens read memory. The play screen looks the game
  up in the store before asking the network. No query library is added (Art. VIII.2): two queries do not justify one.
- Images use `expo-image` (already installed) with `cachePolicy="memory-disk"`, a placeholder colour and a short
  fade. The first visible thumbnails are prefetched after the catalogue loads.
- Free Play filter chips are platform labels derived from the `core` column, because the table has no genre.
- Play counts in the design are not shown: `game_sessions` is not readable without sign-in.
- Fonts (T-53): `@expo-google-fonts/alata`, `instrument-sans`, `spline-sans-mono`, loaded at runtime with
  `useFonts` in the root layout. One-line justification: the design's three type roles, OFL fonts, no native rebuild.
- Icons: `expo-symbols` (already installed) gives SF Symbols on iOS and Material Symbols on Android. This replaces
  the "text labels only" rule in 11.2.
- Palette: primary actions move to the design system's electric blue (`#4D8EFF`), magenta stays for badges.

### 11.6 Tests (test-first, NFR-009, Art. V)

Pure logic, written first and seen failing:
- Contrast helper: returns the WCAG ratio; token pairs in 11.2 pass their minimums.
- Copy guard: scans the text of each Phase 1 screen for forbidden words (11.3).
- Onboarding flag: first launch shows onboarding, after skip it does not, a storage error shows it.
- Tab list: exactly four tabs, in the order of 11.1, with the play route not among them.

Screen tests with Testing Library: each new screen shows its heading and its primary action, Contests has a
disabled Entry, Rankings shows the TEST label, and the splash placeholder logo renders from one asset path.

Device checks (pending device, Art. V.2): look at 360, 390 and 430 pt widths, safe areas on a notched phone,
text at the OS large-font setting, and the landscape play screen unchanged.

### 11.7 Constitution check for the redesign

| # | Gate | Answer |
|---|---|---|
| 1 | Anti-cheat, focus, input and screenshot rules unchanged? | Yes. Play, bridge and metrics code is not edited. |
| 2 | No wallet, payment, real contest or store code? | Yes, with the copy rule in 11.3 and Contests disabled. Q11 pending. |
| 3 | Measured, with evidence? | Not applicable to menus. Device checks are marked pending. |
| 4 | Reuses existing code? | Yes. The game list, playable filter and theme are reused. |
| 5 | Tests first for pure logic? | Yes, 11.6. |
| 6 | Bridge untouched? | Yes. |
| 7 | No secret, no personal data? | Yes. Fixtures are fake names and scores. |
| 8 | Expo managed, no new dependency? | Yes. Fonts are TTF files, icons come with Expo. |
| 9 | Traces to requirement IDs? | Yes, FR-070 to FR-078 and NFR-009. |

### 11.8 Risks

| Risk | Mitigation |
|---|---|
| Stitch HTML is generated markup and may not match RN layout | Hand-built components, checked against the HTML at 390 pt |
| Prize copy reaches a build | Copy guard test (11.6) and Q11 |
| Contests read as live | Entry disabled, "Coming soon" and TEST labels, fixed fixtures |
| SDK 58 router API differs from memory | Read the v58 docs before routes are written |
| Font licence | OFL file in `assets/fonts/` |

### ADR-009. Phase 1 menus use neutral copy (proposed)
Context: Stitch copy names real prizes and contests. Decision: neutral copy and disabled contest entry in
Phase 1 (11.3), until Q11 is answered by the owner and legal. Consequence: screens look like Stitch but say
less; copy changes later are one file each, guarded by the test in 11.6.
