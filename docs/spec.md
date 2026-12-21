# Arcade Champs Mobile: Phase 1 Specification (Device Testing)

Version 0.2 · 15 Dec 2026 · Supersedes the v0.1 draft · Status: ready for planning
Owners: Danjuma (app), Hamza (backend) · Client and acceptance: William Pass
Governed by: [constitution.md](constitution.md) · Technical approach: [plan.md](plan.md) · Work: [tasks.md](tasks.md)

This file says WHAT the Phase 1 app must do and WHY. It deliberately says little about HOW; that is in
the plan. Every requirement has an ID. Anything marked `[NEEDS CLARIFICATION]` is not yet buildable.

---

## 1. Purpose and decision this phase feeds

Phase 1 answers one question for the go or no-go review in the week of 4 Jan 2027:

> Can the existing Arcade Champs games, which run in EmulatorJS on play.arcadechamps.com, run well
> enough inside a phone app to hold fair, scored contests?

"Well enough" and "fair" are defined by the pass marks in section 7 and the parity rules in section 5.
Phase 1 produces evidence and a recommendation. It does not produce a store release.

### Goals
- G1. Play the real games from the real website pipeline on real phones, inside an app.
- G2. Measure frame rate, input delay, audio, heat, battery and load time with a repeatable method.
- G3. Prove screenshots and score reading work the same as on the website.
- G4. Prove anti-cheat sees mobile play the same way it sees web play, or document exactly where not.
- G5. Prove the sign-up human check works in the app, or document the fallback.

### Non-goals (Phase 1)
- Wallet, top-ups, withdrawals, prizes, paid or real contests, push notifications.
- Store listings, store review, store-compliant builds.
- New backend features beyond what the tests need (Hamza exposes only what is listed in section 9).
- Offline play and a bundled emulator (decided at the review, see plan ADR-002).
- Legal and rights questions: parked with the legal team, not tracked here.
- Game "Space Cadet" (custom, non-emulator core). It needs its own evaluation.
- The PS1 game (`metal-slug-x`) unless William adds it as a stress test (spec Q1).

## 2. Users

| Actor | Description |
|---|---|
| Tester | Danjuma or a named colleague running sessions on a test phone with a test account |
| Reviewer | William, reads the results table and evidence and makes the go or no-go call |
| Backend owner | Hamza, supplies the test contest, test accounts and any web route |

There are no public end users in Phase 1.

## 3. User stories and acceptance scenarios

Priority: P1 must work for the review to be possible. P2 needed for a full verdict. P3 is a trial.

### US1 (P1). Tester opens the app and sees the games
- Given the app opens, when the game list loads, then it shows every active game the web admin has
  published in the `games` table, with no sign-in. (FR-003)
- Given a game has no ROM file or uses the custom core, when the list shows it, then it is marked as not
  playable in the app and cannot be opened. (FR-005)

### US2 (P1). Tester plays a game in landscape
- Given the game list, when the tester taps a playable game, then the phone locks to landscape, stays awake, and
  the game becomes playable. (FR-010, FR-011, FR-015)
- Given the game is loading, when 20 seconds pass with no ready signal, then the tester sees an error
  with Retry and the failure is logged. (FR-015)
- Given the tester leaves the play screen, when they confirm, then orientation and screen-awake are
  restored and the session is logged as abandoned. (FR-017)
- Given the WebView tries to navigate to a non-allowlisted address, when that happens, then the
  navigation is blocked and logged. (FR-013)

### US3 (P1). Tester can control the game by touch
- Given a touch phone, when the game loads in Stage 1, then the EmulatorJS virtual gamepad is visible and
  every button of the game's mapping works. (FR-020, FR-022)
- Given Stage 2 is enabled, when the tester presses an overlay button, then the game receives the mapped
  input and the phone gives haptic feedback. (FR-021, FR-022)
- Given three fingers are down, when they press three buttons together, then all three register. (FR-023)

### US4 (P1). Tester gets measurements for every session
- Given a running session, when one second passes, then a frame sample is recorded. (FR-050)
- Given the session ends for any reason, when the end screen shows, then a summary and a saved log exist,
  and the log can be shared as a file. (FR-054, FR-055)
- Given metrics are switched off, when a session runs, then no frame or latency samples are collected but
  device facts, battery and timing still are. (FR-056)

### US5 (P2). Score capture matches the website
- Given a session with a duration D, when it reaches D-15 s, D-10 s and D, then screenshots 1, 2 and 3
  are captured and uploaded in that order, the same as the website. (FR-031, FR-032)
- Given upload fails, when it is retried, then at most three attempts are made, each is logged, and the
  tester is told if all fail. (FR-032)
- Given the final screenshot, when the score reader processes it, then the reader's number equals the
  score a human reads off the same screenshot. (FR-033, PM-6)

### US6 (P2). Anti-cheat treats phone play like web play
- Given hosted mode, when the app goes to the background, then anti-cheat records a focus loss exactly
  as it would for a browser tab switch. (FR-043)
- Given a phone call, notification shade pull, screen lock and app switch (one at a time), when each
  occurs, then the log shows the expected focus events for it. (FR-044)
- Given a tester presses buttons by touch, when the session ends, then the engine's input count and
  actions-per-second reflect those presses. (FR-041)
- Given the session has ended, when any input arrives, then it is ignored, including overlay inputs. (FR-042)

### US7 (P2). Sign-up human check works in the app
- Given the sign-up page loaded in a WebView, when the tester completes the check and registers, then
  the account is created. (FR-060)
- Given the check fails in the WebView, when the tester uses the fallback, then sign-up opens in the
  system browser and the cause of the WebView failure is recorded. (FR-061)

### US8 (P3). Native control overlay trial
- Given both control stages, when the same game is played with each, then the log records which stage
  was used and the measured input delay for each. (FR-024, FR-051)

### US9 (P1). Reviewer can reach a verdict
- Given completed sessions, when the reviewer opens `results.md`, then each phone has a table with go,
  fix or stop per measure, each linked to evidence. (section 7, constitution Art. III)

## 4. Functional requirements

Each requirement is testable. "App" means the mobile app. "Page" means the web page in the WebView.

### Access
- FR-001 Sign-in (email and password, existing Supabase project) is required only to enter a contest
  (scored sessions). It is never required to browse or practise (Q8, 16 Dec 2026). The sign-in screen
  and auth provider stay in the repository, idle, until contest entry is built.
- FR-002 Sign-out clears the stored session. Available only where sign-in is in use.
- FR-003 The app MUST list games where `is_active` is true, showing title and core. If the optional
  test list (`EXPO_PUBLIC_TEST_GAME_SLUGS`) is set, only those slugs are shown; if it is empty, all
  active games are shown.
- FR-004 Practice is free and needs no account: every session without a contest is practice, with no
  session row, no screenshot upload and no score (Art. II). Entering a contest MUST require a signed-in
  user; without one the app sends the tester to sign-in and does not start a scored session. Hosted
  mode (FR-012) needs sign-in too.
- FR-005 A game with no ROM file, or with the `custom` core, MUST be shown as not playable in the app,
  with the reason, and MUST NOT open the play screen.

### Playing
- FR-010 The play screen MUST lock orientation to landscape on entry and restore it on exit. (Added 18 Dec 2026: on web,
  the browser preview, the lock is skipped without error, because web browsers refuse it. Phones are the target.)
- FR-011 The play screen MUST keep the screen awake while mounted and release it on exit. (Same web exception as FR-010.)
- FR-012 In hosted mode the page MUST be given the user's session without sending a token over the bridge
  (see plan ADR-003).
- FR-013 The WebView MUST only load URLs whose origin is on the allowlist built from configuration.
  Other navigation MUST be blocked and logged; links meant for the browser open in the system browser.
- FR-014 The app MUST support two play modes chosen by configuration:
  `frame` (loads the existing emulator frame page directly) and `hosted` (loads the mobile route that
  wraps the player and anti-cheat). Frame mode is the default until hosted mode is delivered.
- FR-015 The app MUST detect page readiness, record the load time from tap to ready, and show an error
  with Retry if readiness does not arrive within 20 seconds.
  In frame mode the tester's "Start session" tap is the only start gesture: the injected shim makes
  EmulatorJS start on load (`EJS_startOnLoaded`), so no second tap on the page's Play button counts
  against the 20 seconds, and media may play without a further gesture.
- FR-016 The app MUST run a session timer for the configured duration (default 900 s, test contests may
  use less) and start the end-of-session flow when it reaches zero.
- FR-017 Leaving the play screen MUST ask for confirmation, then end the session as `abandoned`.
- FR-018 The app MUST log WebView load errors and network loss during a session and show a message.

### Controls
- FR-020 Stage 1: the EmulatorJS virtual gamepad MUST be enabled and usable on touch devices for all
  test games.
- FR-021 Stage 2: the app MUST provide a native overlay with layouts for `arcade`, `nes` and `megadrive`
  that sends press and release to the page and gives haptic feedback on press.
- FR-022 Each game MUST use its own mapping from `games.keymapping`, falling back to the system default
  layout when the game has none.
- FR-023 Overlay buttons MUST have a hit area of at least 44 by 44 points, stay within safe areas, and
  support at least three simultaneous touches.
- FR-024 (amended 18 Dec 2026, owner decision: the choice step is removed from the player flow). The play screen
  MUST NOT show a setup or choice step before a session. A session starts as soon as the game is ready to load,
  with Stage 1 (built-in gamepad) and sampling on. The stage used MUST still be written to the session log.
  The Stage 2 trial (T-34) needs a way to select Stage 2 that is not on the player screen; see FR-056 and T-67.

### Score capture
- FR-030 At session start the app MUST create a `game_sessions` row (status `active`) for the test contest
  with a new UUID `session_id`, as the website does. (In hosted mode the page does this; the app MUST NOT
  create a second row.)
- FR-031 Screenshots MUST be requested at T-15 s (index 1), T-10 s (index 2) and at session end
  (index 3, after the same pause-and-settle routine the website uses).
- FR-032 Screenshots MUST be uploaded to the `upload-screenshot` function with the player's access token
  and fields `screenshot`, `session_id`, `index`. On failure the app MUST retry up to three times with
  backoff and log each attempt.
- FR-033 In frame mode the app MUST send the final screenshot to the score reader and show the returned
  score on the end screen next to the screenshot. (In hosted mode the page does this.)
- FR-034 A screenshot that is blank, all one colour, or under 500 bytes of data MUST be flagged in the log
  and shown to the tester.

### Anti-cheat and app state
- FR-040 In hosted mode the page's anti-cheat engine MUST run unmodified and the app MUST only observe
  its verdict (`anticheat:verdict`).
- FR-041 Input from the virtual gamepad and from the native overlay MUST be counted by the engine as
  inputs, under the same minimum-input, actions-per-second and burst rules as keyboard input.
  `[NEEDS CLARIFICATION: Q5, where the touch-to-input mapping lives (page or shim); Hamza to confirm]`
- FR-042 After session end, the page MUST ignore all further input, including synthetic input from the
  native overlay. Overlay events MUST be marked as synthetic so they can be rate-checked and audited.
- FR-043 The app MUST map React Native `AppState` to `app:state` messages (`active`, `inactive`,
  `background`) and the page MUST turn them into the same focus-lost and focus-gained events as a
  browser tab switch.
- FR-044 The app MUST log each interruption (call, notification shade, screen lock, app switch,
  rotation) with the focus events the page recorded, so expected and actual can be compared.

### Human check
- FR-060 The app MUST open the website's sign-up page in a WebView and allow a full sign-up on each test
  phone.
- FR-061 If the human check does not work in the WebView, the app MUST offer sign-up in the system
  browser and the tester MUST be able to record the failure cause.

### Measurement
- FR-050 Once per second the page MUST report frames per second, dropped frames and the longest gap
  between frames in that second.
- FR-051 The page MUST report touch-to-next-paint delay for each touch (JS-visible delay). True
  tap-to-photon delay is measured by video (test plan), not by the app.
- FR-052 Each session log MUST record device model, OS and version, total RAM, WebView or Safari
  version, app build, SDK version, play mode and control stage.
- FR-053 Each session log MUST record battery level and charging state at start and end. Thermal state
  MUST be recorded where the platform allows it without extra native code, otherwise it is collected
  by the test plan procedure. `[NEEDS CLARIFICATION: Q6, thermal on iOS]`
- FR-054 On any end (completed, abandoned, error, crash recovery on next start) the app MUST write a
  `SessionLog` v1 JSON file and let the tester share it via the system share sheet.
- FR-055 The end screen MUST show the in-app computed summary (average fps, 1% low fps, stall count over
  one second, input delay p50 and p95, load time, battery change) and mark each against its pass mark
  where the pass mark can be measured in-app.
- FR-056 A setting MUST allow turning frame and latency sampling off, to measure overhead. (Amended 18 Dec 2026:
  the on-screen switch is removed with FR-024. Until a tester setting is specified, sampling stays on, and the
  metrics-off run (T-45) and the Stage 2 trial (T-34) are blocked.)
  `[NEEDS CLARIFICATION: Q12, how a tester selects Stage 2 and turns sampling off without the player screen: build flag, environment value or a hidden tester screen]`

### Play page and anti-cheat (added 21 Dec 2026 by Hamza; pending Danjuma review)
Owner: Hamza. Contract: [bridge-contract.md](bridge-contract.md). Background: the website (including
`public/game-frame.html`) is not changed for the app, so the app loads its own play page. The app's existing
frame mode keeps working; only the base URL changes (bridge-contract section 7).
- FR-090 The app MUST be able to load the game from `play-page/` (hosted on our own origin), which posts the
  same `emulator_game_start` and `emulator_screenshot` messages as the website frame and accepts the same
  `CAPTURE_SCREENSHOT` and `END_SESSION_PAUSE` commands.
- FR-091 The play page MUST pin EmulatorJS to one version (4.2.3 today) and MUST NOT load analytics or any
  third-party script other than that pinned EmulatorJS build.
- FR-092 In contest mode (the default) the play page MUST block save and load state, cheats, fast forward,
  slow motion and rewind, whether they come from input, menus or direct calls, MUST ignore settings saved in
  earlier sessions, and MUST report each blocked attempt or reset.
- FR-093 The play page MUST count each button press once (press edge) at EmulatorJS's single input path, for
  touch, keyboard, gamepad and overlay alike, with its source. This answers Q5 (counting lives in the page).
- FR-094 The play page MUST report touch events (position, size, force, trusted flag), emulator frame counts
  against animation-frame ticks, and its capabilities, within the size and rate limits of the contract.
- FR-095 After `END_SESSION_PAUSE` the play page MUST pause the emulator and drop every later input,
  including overlay input, then return screenshot 3 after the same 2 s settle as the website.
- FR-096 Overlay key events (Stage 2) MUST reach the game through EmulatorJS's control table, and be marked
  as overlay input.
- FR-097 `vgamepad=0` MUST hide EmulatorJS's own touch gamepad (dependency D8, now met by the play page).

### Server-owned sessions (added 21 Dec 2026 by Hamza; built, not deployed)
Detail: Hamza's anti-cheat plan (Claude project doc `05-anticheat-master-plan.md`, version 2). All mobile data
lives in a separate `mobile` database schema; nothing is written to the website's tables until William
approves mobile in real contests.
- FR-100 A scored session MUST be started by the server (`mobile-session/start`), which sets the session id,
  a one-time nonce and the deadline from the server clock. The app MUST NOT insert or update `game_sessions`.
- FR-101 Telemetry from the play page MUST reach the server in heartbeats (`mobile-session/heartbeat`) that
  the server time-stamps; the first heartbeat marks play start.
- FR-102 Screenshots and recordings MUST be uploaded through `mobile-session/upload` (recordings through a signed upload URL from `mobile-session/recording-url`), which accepts each
  index once and only inside the session's server-time window.
- FR-103 The score MUST be read by the server from the stored final screenshot (copy of the website's n8n
  score reader, called with a secret). The app MUST NOT call the score reader or send a score.
- FR-104 The verdict MUST be computed by the server from stored evidence, with per-rule thresholds per
  platform and game, each rule in `off`, `shadow`, `flag` or `reject` mode.
- FR-105 A session that is not submitted MUST be finalised by the server after its deadline plus grace
  (`mobile-finalize`, every 5 minutes). A failed score read is retried up to 3 times, then the session is
  closed without a score. A failed read is never stored as 0.
- The API the app calls is in [bridge-contract.md](bridge-contract.md) section 9.

### Redesign and new screens (added 17 Dec 2026)
Source of the look: the Stitch project "Retro Gaming Mobile App" (ID 4578619212479132248), saved as HTML in
`docs/design/`. The HTML is a visual reference only. It is never copied into the app as a web page.
- FR-070 The app's menu and shell screens MUST follow the Stitch designs for layout, colour and type. The
  redesign changes how the menus look only. It MUST NOT change the play flow (FR-010 to FR-018), the bridge
  (FR-040 to FR-044), measurement (FR-050 to FR-056) or anti-cheat rules (Art. I).
- FR-071 The splash screen MUST show a placeholder logo. The final logo is supplied by the owner later, and
  swapping it MUST need only one asset file to change.
- FR-072 The dashboard MUST list active games from the same source and filter as FR-003 and MUST NOT add a
  new data source.
- FR-073 Free Play MUST start a practice session with no sign-in, as FR-004 requires, using the existing play
  flow.
- FR-074 The Contests screen MUST be visual only in Phase 1. Its entry action MUST be disabled and MUST NOT
  take an entry fee, show a prize or call any payment or contest code (Art. II). (Q9 answered 18 Dec 2026:
  visual only. Phase 1 copy is neutral, with no prize, money or entry-fee wording, even where the Stitch design has it.
  Q11 stays open for the final wording check.)
- FR-075 The Live Leaderboard MUST be visual only in Phase 1. It MUST show clearly marked test data and MUST
  NOT read live results until a later requirement defines that source. The tab is labelled "Rankings".
  (Q9 answered 18 Dec 2026: visual only.)
- FR-076 The three onboarding screens MUST show on first launch only, MUST be skippable, MUST store the
  "seen" flag on the device, and MUST NOT require sign-in.
- FR-077 Menu screens MUST be portrait and MUST fit phone widths of 360 to 430 points without horizontal
  scrolling, respecting safe areas. The play screen stays landscape (FR-010).
- FR-078 Every tappable element on the new screens MUST have a hit area of at least 44 by 44 points.
- FR-079 (added 17 Dec 2026, owner request) Game data MUST be fetched once and shared by every screen (splash,
  dashboard, Free Play, play). One request runs at a time; a second caller reuses it. The last good list is kept
  on the device so the menus show instantly on the next start, then refresh in the background when older than
  10 minutes. Pull to refresh forces a new fetch. A failed refresh keeps the last good list on screen.
- FR-080 Game cards MUST show the game's thumbnail from the `games.thumbnail_path` column, served from the public
  `game-thumbnails` storage bucket (the website's source), resized by the server to the card size and cached on
  disk by the image component. A game with no thumbnail shows a neutral placeholder.
- FR-081 Game cards and the dashboard MAY show each game's top score and the player's public display name, read
  once with the public `get_global_leaderboard` function, read only. Contest titles and prizes are not shown.
  If that read fails, games still show without scores.
- NFR-009 Each new screen MUST have a Testing Library test, written first (Art. V), that checks its
  visible text, its navigation action and its disabled states. Device look is checked on a real phone
  and marked "pending device" until then.

## 5. Parity rules (fairness)

These restate constitution Article I as testable rules.

- PR-1. The same game, core, ROM, keymapping and anti-cheat limits apply on phone as on web.
- PR-2. Focus loss on phone is counted the same as a tab switch (FR-043, FR-044).
- PR-3. A touch press counts as exactly one input to the engine (FR-041).
- PR-4. The screenshot schedule and the end-of-session pause routine are identical to the website's
  (FR-031).
- PR-5. If any rule cannot be met, the phone result is stop for scored play until fixed.

## 6. Non-functional requirements

- NFR-001 TypeScript strict mode, lint and type-check clean at every commit.
- NFR-002 Unit tests exist for all pure modules and run in under 60 seconds. Line coverage of pure
  modules (`bridge`, `metrics`, `controls`, `session`) is at least 90 percent.
- NFR-003 No crash during a 15-minute session on any test phone (crash-free is 100 percent in Phase 1).
- NFR-004 Metric messages: at most one per second per type, each under 1 KB. Screenshots are the only
  large messages and are sent at most three times per session.
- NFR-005 No secret or personal data in the repository, logs or exports (constitution Art. VII).
- NFR-006 App cold start to game list under 3 seconds on the low-end phone (recorded, not a gate).
- NFR-007 All user-visible errors are readable on a landscape phone screen and never require a debugger.
- NFR-008 A local Android development build (`npm run android`) succeeds on a Windows build machine,
  including native paths over 260 characters, with no hand edits to `android/`. Builds on other
  operating systems are unaffected.

## 7. Measurements and pass marks

Proposed marks. `[NEEDS CLARIFICATION: Q7, William signs off the numbers before test week]`

Sample: per phone, per game, three sessions of 15 minutes. Control: the same game and duration on the
same phone in its normal browser (Chrome on Android, Safari on iPhone) with the same measurement script.

| ID | Measure | Pass mark (go) | Method and tool | Aggregation |
|---|---|---|---|---|
| PM-1 | Frame rate | Average at least 92 percent of the core's native rate (at least 55 fps for 60 fps cores); 1 percent low at least 45 fps; zero gaps over 1 s | In-app frame samples (FR-050) | Per session; verdict uses the worst of the three sessions |
| PM-2 | Touch delay | Slow-motion video median tap-to-photon under 100 ms; in-app p95 touch-to-paint under 50 ms | 240 fps slow-motion video, 20 taps per session; in-app samples (FR-051) | Median of 20 taps per session; worst session decides |
| PM-3 | Audio | In sync, no crackle, starts after first tap on iOS | Tester checklist plus 30 s clap test on video | Pass only if all three sessions pass |
| PM-4 | Heat | Android thermal status stays below `MODERATE`; iPhone thermal state stays at or below `fair`; no warning shown | Android `adb shell dumpsys thermalservice` every 60 s; iPhone per Q6 | Highest status seen in any session |
| PM-5 | Battery | Under 10 percent per 15 minutes, starting at 80 percent or more, unplugged, brightness 50 percent | App battery start and end (FR-053) | Mean of three sessions; each must be under 12 percent |
| PM-6 | Score reader | Reader's number equals the number a human reads on the same screenshot, every session | Human reads screenshot 3 independently, compared with reader output (FR-033) | All sessions must match |
| PM-7 | Load time | Tap to game ready under 5 s on Wi-Fi | App load time (FR-015), cold app, warm network, 5 loads per game | Median of 5; worst game decides |

### Verdict rule
- go: the row meets its mark on every phone in its tier.
- fix: the mark is missed by up to 20 percent, or on only one phone, and the plan names a concrete,
  bounded remedy (for example, lower render resolution, a core setting, a page change).
- stop: the mark is missed by more than 20 percent, or the cause is structural (for example, no
  cross-origin isolation, audio cannot start, anti-cheat cannot see input).
- Overall: the review recommends GO only if there is no stop, and every fix has an owner and a date.
  A stop on any parity rule (section 5) blocks scored play on that platform.

## 8. Edge cases

- Phone call, alarm, notification shade, screen lock, app switch, rotation during play (FR-044).
- Network loss and recovery mid-session; ROM or emulator files failing to download (FR-018).
- Low battery or Battery Saver mode on; thermal warning mid-session.
- Session timer reaching zero while the app is in the background.
- Screenshot upload failing at the end; score reader timing out or returning a non-number.
- Two sessions started quickly in a row; Back gesture during load; WebView process killed by the OS.

## 9. Dependencies and assumptions

| # | Dependency | Owner | Needed by |
|---|---|---|---|
| D1 | A flagged test contest with zero entry fee, and its ID | Hamza | Before first scored session |
| D2 | Test accounts (not shared through the repo) | Hamza | Before first sign-in test |
| D3 | A mobile route `/m/play/:gameSlug?contest=:id` wrapping the player and anti-cheat, plus the page-side bridge for `app:state`, touch input counting and `anticheat:verdict` | Hamza | Start of week 4 (hosted mode) |
| D4 | Confirmation that `upload-screenshot` and the score reader accept calls from the app (no browser-only checks) | Hamza | Week 2 |
| D5 | Android phone(s), iPhone, USB debugging, a 240 fps capable camera | Danjuma | Week 1 |
| D6 | Apple Developer account and a distribution route for iOS testers | William or Danjuma | Before iOS testing |
| D7 | An EAS account for cloud builds (the build machine is Windows) | Danjuma | Week 1 |
| D8 | `game-frame.html` accepts `vgamepad=0` to hide EmulatorJS's own virtual gamepad (Stage 2), a one-line web change | Hamza | Before the Stage 2 trial |

Assumptions: the website's `game-frame.html` can be loaded top-level in a WebView; EmulatorJS is loaded
from its public CDN; the Supabase anon key is publishable by design.

## 10. Clarifications

### Open (block the named work)

| ID | Question | Owner | Blocks |
|---|---|---|---|
| Q1 | Which four games are tested? The website has 12 (9 arcade, 1 NES, 1 Mega Drive, 1 PS1, plus the custom pinball). Proposal, one per system and the hardest case of each: `tetris` (NES), `ultimate-mk-3` (Mega Drive), `outrun` (arcade, strictest input and focus limits), `metal-slug` (arcade, needs Neo Geo BIOS, heaviest 2D). Optional stress test: `metal-slug-x` (PS1 core, heaviest of all, needs a fourth control layout). | William | Test week, not the build |
| Q2 | Android only, or Android and iOS, for the go or no-go? Plan assumes Android first, iOS if D6 is ready. | William | iOS build and test |
| Q5 | Where does touch-to-input counting live: the page, or the injected shim? (FR-041) | Hamza | FR-041, hosted-mode anti-cheat test. **Answered 21 Dec 2026 (Hamza): in the page, at EmulatorJS `simulateInput` (FR-093).** |
| Q6 | How is iPhone thermal state read without a Mac? Options: Mac with Xcode Instruments, or a small native module (needs ADR). | Danjuma | PM-4 on iPhone |
| Q7 | Sign-off of section 7 numbers. | William | Test week |
| Q9 | Contests and Live Leaderboard in Phase 1: visual only with the entry action disabled (recommended), or left out until Phase 2? (FR-074, FR-075) | Danjuma | Build of FR-074, FR-075. **Answered 18 Dec 2026: visual only, both tabs added.** |
| Q10 | The three uploaded images in the Stitch project (`image-adeac0`, `image-1fbd2a`, `image-1e26eb`) are not screens. What are they, and where are they kept? | Danjuma | Any use of those images |
| Q11 | The Stitch copy says "Real Prizes", "Win $250 Amazon gift card", "Paid Contests", "Entry Fee" and "Prize Pool". Phase 1 has no prize code (Art. II) and legal review is parked. Proposal: Phase 1 menus use neutral copy with no prize, money, entry-fee or "real" wording, and the Stitch layout is kept. Confirm, or name the copy to keep. (FR-070, FR-074) `[NEEDS CLARIFICATION: Q11]` | Danjuma, with legal | Copy of splash, onboarding, dashboard, contests |

### Resolved

| ID | Answer |
|---|---|
| Q3 | Hosted route versus bundled page: hosted first; bundled decided at the review (ADR-002). |
| Q4 | Backend work needed: D1 to D4 above. |
| Q8 | Sign-in (16 Dec 2026, Danjuma): practice is free with no sign-in; sign-in comes in only when a tester enters a contest. Until contest entry exists, the sign-in code stays idle, not deleted. The web admin controls content; the app lists all active games from Supabase. The frame page is served from the public site (`www.arcadechamps.com`); `play.arcadechamps.com` is behind Vercel login and cannot load in a WebView. |
| Legal | Rights, store policy and real-money rules are parked with the legal team and are out of this spec. |

## 11. Review and acceptance checklist

- [ ] Every FR, NFR and PM has an ID, is testable, and has an owner.
- [ ] No `[NEEDS CLARIFICATION]` remains on work that is about to start.
- [ ] Each user story has at least one acceptance scenario with a requirement ID.
- [ ] Each pass mark has method, tool, sample, aggregation and a control.
- [ ] The constitution check in `plan.md` passes.

## 12. Differences from the v0.1 draft (why the spec changed)

1. v0.1 said the hosted page reuses the anti-cheat as it stands. In the website, anti-cheat, session
   creation and the screenshot schedule live in the parent React page (`ContestPlay`, `useAntiCheat`),
   not in the emulator frame (`game-frame.html`). So reuse needs either a new mobile route (hosted mode)
   or the app doing the parent's job (frame mode). The spec now names both (FR-014).
2. The anti-cheat counts keyboard events. Touch input produces none. FR-041 and FR-042 make this explicit.
3. The score reader is a separate service the website calls after upload; upload alone does not read the
   score. FR-033 and PM-6 cover it.
4. `game_sessions.contest_id` is required, so test sessions need a flagged test contest (D1).
5. Pass marks now have method, sample, aggregation and a control, plus a verdict rule.
6. v0.1 listed `app/` for routes; Expo SDK 58 puts routes in `src/app/`.
