# Arcade Champs Mobile: Product Specification (Development and Store Launch)

Version 1.0 · 20 Dec 2026 · Supersedes v0.2 (Phase 1 device testing) · Status: ready for planning
Owners: Danjuma (app), Hamza (backend) · Client and acceptance: William Pass
Governed by: [constitution.md](constitution.md) · Technical approach: [plan.md](plan.md) · Work: [tasks.md](tasks.md)
Build and tester distribution: [distribution.md](distribution.md)

This file says WHAT the app must do and WHY, from today's working build to a public release on Google Play
and the Apple App Store. It says little about HOW; that is in the plan. Every requirement has an ID.
Anything marked `[NEEDS CLARIFICATION]` is not buildable until the owner answers it.

---

## 1. Purpose

Phase 1 is finished. The question it asked was answered by building and running the app:

> Can the existing Arcade Champs games, which run in EmulatorJS on the website, run inside a phone app?

Result: yes. The app runs the games on the owner's Android phone, and an internal Android build
(EAS `preview`, APK) has been shared with the team (William, Hamza, James) for testing. Formal
measurement, pass marks and the go or no-go review are replaced by the launch quality bars in section 7.

This version of the spec drives the work from here to the public:

> Ship Arcade Champs to Google Play and the Apple App Store as a polished, fair, safe mobile home for the
> Arcade Champs games, then add contests on top of it.

### Goals
- G1. Release 1: a store-approved app on Google Play and the App Store where anyone can sign up, browse the
  catalogue and play every playable game for free, on phone, with the same fairness rules as the website.
- G2. A repeatable release pipeline: tagged production builds, store submission, staged rollout, and
  over-the-air fixes for JavaScript-only changes, all from the EAS account.
- G3. Store readiness by design: privacy, account deletion, content rating, test account for reviewers,
  and listing assets are requirements, not afterthoughts.
- G4. Scored contest play with anti-cheat parity (hosted mode) as Release 2, gated on the open questions
  in section 10 (money, legal, backend).
- G5. Keep what Phase 1 proved: the bridge, the controls, the session log and the catalogue. No rewrite.

### Non-goals (Release 1)
- Wallet, top-ups, withdrawals, prizes, entry fees or any real-money feature (Release 3, section 4.8).
- Contest entry and scored sessions in the store build (Release 2).
- Offline play and a bundled emulator (decision ADR-002 stays: hosted page first).
- Game "Space Cadet" (custom core, not our own game; see FR-112) and any game the web admin marks not playable.
- Tablets as a design target (they run the phone layout), Android TV, watch, web build of the app.
- Push notifications (FR-4xx, later), social sharing features, chat.

## 2. Users

| Actor | Description |
|---|---|
| Player | Anyone who installs the app from a store. Browses and practises without an account; signs up to enter contests and to keep a profile. |
| Tester | Danjuma, William, Hamza, James and invited testers using internal or closed-testing builds before launch. |
| Store reviewer | Apple and Google staff who must be able to open the app and reach every feature, using a test account we supply. |
| Admin | Staff who publish games and contests on the website admin. The app reads what the admin publishes. |
| Backend owner | Hamza: web routes, Supabase, edge functions, hosted play route, accounts. |

## 3. Release stages

| Stage | Audience | Distribution | Content | Exit gate |
|---|---|---|---|---|
| R0. Internal (today) | Team | EAS `preview` APK link, internal | Free play, no sign-in required | Section 9 checklist for R0 passes |
| R1a. Closed beta | Invited testers | Google Play closed testing, TestFlight (internal then external) | R0 plus sign-up, sign-in, profile, account deletion | Quality bars (section 7) pass on the device matrix; no open blocker |
| R1b. Public launch | Everyone, chosen countries | Google Play production (staged rollout), App Store | Free play, accounts, catalogue, top scores | Store approval on both; crash-free sessions at target (NFR-003) |
| R2. Contests | Signed-in players | Update of the same listing | Contest list, entry, scored sessions in hosted mode, rankings with real data | Anti-cheat parity proven on device (section 5), Q13 to Q16 answered |
| R3. Money | Signed-in players in permitted regions | Update, possibly separate regional release | Wallet, entry fees, prizes | Legal approval and store approvals; spec section 4.8 unblocked |

Release 1 never contains code paths for R2 or R3 that a player can reach. Disabled screens are allowed
only where the copy is neutral (FR-074).

## 4. Functional requirements

Each requirement is testable. "App" means the mobile app. "Page" means the web page in the WebView.
IDs FR-001 to FR-081 are carried over from the Phase 1 spec so existing code and tests keep their traceability.
Status key: **Built** (in the repository and working on a device), **Partial**, **New** (to build),
**Blocked** (has an open clarification).

### 4.1 Access and accounts

| ID | Requirement | Status |
|---|---|---|
| FR-001 | Browsing and practising need no account. Sign-in is required only to enter a contest (R2), and for features that belong to a profile (FR-106 and FR-113 to FR-117). | Built (sign-in screens exist, idle) |
| FR-002 | Sign-out clears the stored session on the device. | Built |
| FR-003 | The app lists games where `is_active` is true, with title and platform. An optional slug list (`EXPO_PUBLIC_TEST_GAME_SLUGS`) narrows the list for internal builds only; production builds MUST ignore it. | Built, production rule New |
| FR-004 | Practice is free and needs no account: no session row, no screenshot upload, no score. Contest entry requires a signed-in user (R2). Hosted mode requires sign-in. | Built |
| FR-005 | A game with no ROM file, or a `custom` core game that is not one of our own (FR-112), is shown as not playable with the reason and cannot open the play screen. | Built |
| FR-113 | Sign-up with email and password in the app, using the existing Supabase project, with email confirmation if the web does so. The human check (FR-060) applies. | Partial (check built; full sign-up flow New) |
| FR-114 | Sign-in with email and password, and password reset by email. | Partial (sign-in built; reset New) |
| FR-115 | Account deletion inside the app, reachable from the profile, which deletes the account and its personal data on the backend (or starts that process and says how long it takes). Both stores require this when an app lets people create accounts. | New, `[NEEDS CLARIFICATION: Q14, backend delete path]` |
| FR-116 | If any third-party sign-in (Google, Facebook and similar) is added, the Apple sign-in option MUST be offered on iOS where the store policy requires it. Release 1 offers email and password only, so this is not built. | Decision recorded |
| FR-117 | Profile screen: display name, sign-out, delete account, app version, links to Terms and Privacy Policy. Display name rules match the website. | New |
| FR-106 | The auth session is stored in hardware-backed secure storage, not plain AsyncStorage (closes ADR-005). | New |

### 4.2 Playing

| ID | Requirement | Status |
|---|---|---|
| FR-010 | The play screen locks landscape on entry (upright for our own games made for it, FR-112) and restores the previous orientation on exit. On web preview the lock is skipped without error. | Built |
| FR-011 | The play screen keeps the screen awake while mounted. Same web exception. | Built |
| FR-012 | In hosted mode the page gets the user's session without a token crossing the bridge (ADR-003). | Built (injection), needs hosted route |
| FR-013 | The WebView loads only origins on the allowlist built from configuration. Other navigation is blocked and logged; links meant for a browser open in the system browser. | Built |
| FR-014 | Two play modes, chosen by configuration: `frame` (loads the frame page directly, practice only) and `hosted` (loads the mobile route that wraps player and anti-cheat, needed for contests). Production Release 1 uses `frame`. | Built, hosted Blocked on D3 |
| FR-015 | The app detects page readiness, records load time, and shows an error with Retry if readiness does not arrive in 20 seconds. In frame mode EmulatorJS starts on load so the 20 seconds cover no second tap. | Built |
| FR-016 | A session timer runs for the configured duration (default 900 s) and starts the end-of-session flow at zero. | Built |
| FR-017 | Leaving the play screen asks for confirmation, then ends the session as `abandoned`. | Built |
| FR-018 | WebView load errors and network loss during a session are logged and shown as a message. | Built |
| FR-107 | The play screen shows a clear offline message when the device has no network at launch of a game, and recovers when the network returns. | New |
| FR-112 | Our own web games (the `custom` core) listed in `lib/ownGames.ts` are playable. The app opens the game's page on the play site, answers it as the website's player does (start, screenshots, end of session), locks the orientation the game is made for, and keeps Exit and the timer in their own row so they never cover the game's score. First game: "Pinball: Deep Space" (`pinball-by-arcade-champs-v*/index.html`), upright. Other custom games stay not playable. These games carry the platform label "Web & Mobile" on cards and filter chips; other custom games read "Web". A saved game list is re-judged by the running version, so an update never shows an old "not playable". | Built (29 Dec 2026), device check pending |

### 4.3 Controls

| ID | Requirement | Status |
|---|---|---|
| FR-020 | Stage 1: the EmulatorJS virtual gamepad is enabled and usable on touch devices for every playable game. | Built, device check per game |
| FR-021 | Stage 2: a native overlay with layouts for `arcade`, `nes` and `megadrive` sends press and release to the page with haptic feedback. | Built, not default |
| FR-022 | Each game uses its own mapping from `games.keymapping`, falling back to the system default layout. Up to three extra buttons are drawn with short labels. | Built |
| FR-023 | Overlay buttons have a hit area of at least 44 by 44 points, stay inside safe areas, and support at least three simultaneous touches. | Built |
| FR-024 | The play screen shows no setup or choice step; a session starts as soon as the game is ready, with Stage 1 and sampling on. The stage used is written to the session log. Choosing Stage 2 is a tester setting, not a player step. | Built, tester setting `[NEEDS CLARIFICATION: Q12]` |

### 4.4 Score capture (contest sessions, R2)

| ID | Requirement | Status |
|---|---|---|
| FR-030 | At contest session start a `game_sessions` row is created (status `active`, new UUID). In hosted mode the page does this and the app does not create a second row. | Built (frame), hosted Blocked |
| FR-031 | Screenshots are requested at T-15 s (index 1), T-10 s (index 2) and at the end (index 3), as the website does. | Built |
| FR-032 | Screenshots upload to `upload-screenshot` with the player's access token and fields `screenshot`, `session_id`, `index`. Up to three attempts with backoff; each is logged. | Built |
| FR-033 | The score reader result is shown next to the final screenshot. In hosted mode the page does this. | Built (frame) |
| FR-034 | A blank, single-colour or under-500-byte screenshot is flagged in the log and shown to the player. | Built |

### 4.5 Anti-cheat and app state (fairness parity, constitution Art. I)

| ID | Requirement | Status |
|---|---|---|
| FR-040 | In hosted mode the page's anti-cheat engine runs unmodified; the app only observes its verdict. | Blocked on D3 |
| FR-041 | Input from the virtual gamepad and the native overlay is counted by the engine as inputs under the same minimum-input, actions-per-second and burst rules as keyboard input. `[NEEDS CLARIFICATION: Q5, where the touch-to-input mapping lives (page or shim); Hamza to confirm]` | Blocked |
| FR-042 | After session end the page ignores all further input, including synthetic overlay input. Overlay events are marked synthetic. | Built (shim), page side Blocked |
| FR-043 | The app maps `AppState` to `app:state` messages and the page turns them into the same focus-lost and focus-gained events as a browser tab switch. | Built |
| FR-044 | Each interruption (call, notification shade, lock, app switch, rotation) is logged with the focus events the page recorded. | Built, device matrix pending |

R2 scored play is allowed on a platform only when FR-040 to FR-044 pass on that platform (section 5, PR-5).

### 4.6 Human check

| ID | Requirement | Status |
|---|---|---|
| FR-060 | The app opens the website's sign-up page in a WebView and allows a full sign-up on each supported phone. | Built, per-phone check pending |
| FR-061 | If the human check fails in the WebView, sign-up opens in the system browser and the cause is recorded. | Built |

### 4.7 Diagnostics and measurement (kept, now a support tool)

| ID | Requirement | Status |
|---|---|---|
| FR-050 | Once per second the page reports frames per second, dropped frames and longest frame gap. | Built |
| FR-051 | The page reports touch-to-next-paint delay for each touch. | Built |
| FR-052 | Each session log records device model, OS and version, RAM, WebView version, app build, SDK version, play mode and control stage. | Built |
| FR-053 | Each log records battery level and charging state at start and end; thermal state where the platform allows it without extra native code. | Built |
| FR-054 | On any end (completed, abandoned, error, recovered on next start) the app writes a `SessionLog` v1 file. In production builds sharing the log is a support action in the profile screen, not a step in the play flow. | Built, production change New |
| FR-055 | The end screen shows the computed summary and marks the launch quality bars (section 7). Production builds show a short result card; the full numbers are kept for the log. | Built, production card New |
| FR-056 | A setting turns frame and latency sampling off. | `[NEEDS CLARIFICATION: Q12]` |
| FR-108 | Crash and error reporting reaches the team with app version, device model and OS, and no email, name or token. | New, `[NEEDS CLARIFICATION: Q17, tool choice]` |
| FR-109 | Product analytics record screen views and the funnel: install, first game started, first game completed, sign-up. No personal data in events; consent rules follow the privacy policy. | New, `[NEEDS CLARIFICATION: Q17]` |

### 4.8 Contests, rankings, wallet (R2 and R3)

| ID | Requirement | Status |
|---|---|---|
| FR-074 | The Contests screen is visual only in Release 1: entry disabled, no prize, money or entry-fee wording, no call to any contest or payment code. | Built |
| FR-075 | Rankings are visual only in Release 1 and show clearly marked test data. | Built |
| FR-201 | (R2) Contest list shows contests published on the website, with state (upcoming, open, closed), time left and rules. | `[NEEDS CLARIFICATION: Q13]` |
| FR-202 | (R2) A signed-in player can enter a free contest and play a scored session in hosted mode. | Blocked on D1, D3, Q5 |
| FR-203 | (R2) Rankings read live results from a public read-only source. | Blocked on Q13 |
| FR-204 | (R2) A contest result screen shows score, rank, screenshot evidence status and the anti-cheat outcome in plain words. | `[NEEDS CLARIFICATION: Q13]` |
| FR-301 | (R3) Wallet balance, top-up, withdrawal, entry fee and prize payout. | `[NEEDS CLARIFICATION: Q15, legal and store route]` |
| FR-302 | (R3) Age gate, region gate and responsible-play controls. | `[NEEDS CLARIFICATION: Q15]` |

FR-201 to FR-204 and FR-301 to FR-302 MUST NOT be planned or built until their clarifications are answered
and the markers removed in the same commit as the answer (constitution Art. IX.3).

### 4.9 Design system and menus (carried over)

- FR-070 Menus and shell screens follow the Stitch design (`docs/design/`) for layout, colour and type, and do
  not change the play flow, bridge, measurement or anti-cheat rules. **Built.**
- FR-071 The splash shows the real logo from one asset file. **Built** (real logo in place since 18 Dec 2026).
- FR-072 The dashboard lists active games from the same source and filter as FR-003. **Built.**
- FR-073 Free Play starts a practice session with no sign-in. **Built.**
- FR-076 Onboarding (three screens) shows on first launch only, is skippable, stores a "seen" flag, and needs no
  sign-in. **Built.**
- FR-077 Menu screens are portrait and fit 360 to 430 point widths with safe areas. The play screen stays
  landscape. **Built, device layout check pending.**
- FR-078 Every tappable element has a hit area of at least 44 by 44 points. **Built, device check pending.**
- FR-079 Game data is fetched once, shared by every screen, kept on the device, refreshed in the background
  after 10 minutes, and pull to refresh forces a fetch. **Built.**
- FR-080 Game cards show the thumbnail from `games.thumbnail_path` (public `game-thumbnails` bucket), resized
  by the server and cached on disk. **Built.**
- FR-081 Cards and the dashboard may show each game's top score and public display name from
  `get_global_leaderboard`, read only. **Built.**
- FR-110 The app supports the OS dark appearance only (it is a dark design) and respects large-text settings
  without clipped or overlapping text up to 130 percent. **New.**
- FR-111 Accessibility basics: every control has an accessibility label, contrast follows `ui/contrast.ts`
  minimums, and screens work with TalkBack and VoiceOver for the menu flow (the game itself is not required to
  be screen-reader playable). **New.**

### 4.10 Store readiness and release

| ID | Requirement | Status |
|---|---|---|
| FR-401 | Final application identifiers for both stores (Android package, iOS bundle identifier), set before the first store upload. They cannot change afterwards. Today both are `com.arcadechamps.phase1test`, which is a test name. | `[NEEDS CLARIFICATION: Q18]` |
| FR-402 | Store accounts exist and are owned by the company, not a person: Google Play Console and Apple Developer Program, with roles for the team. | `[NEEDS CLARIFICATION: Q19]` |
| FR-403 | A public privacy policy and terms of service URL on the website, matching what the app and backend actually collect. Linked inside the app (FR-117) and in both store listings. | `[NEEDS CLARIFICATION: Q20, who writes and hosts them]` |
| FR-404 | Store data disclosures (Google Play Data safety form, Apple App Privacy answers) written from a data inventory the plan maintains. | New |
| FR-405 | Content rating questionnaires completed (Google Play, Apple age rating). Retro games with no gambling in R1. | New |
| FR-406 | Store listing assets: name, short and full description, 512 px icon, feature graphic (Google Play), phone screenshots in the sizes each store requires, optional preview video, support URL, marketing URL, support email. | New, `[NEEDS CLARIFICATION: Q21, copy and who supplies screenshots]` |
| FR-407 | A reviewer test account and reviewer notes explain every gated feature to Apple and Google. The test account is shared through the store consoles, never in the repository. | New |
| FR-408 | The app requests no permission it does not use. Android permissions and iOS usage strings are reviewed before each store submission. | New |
| FR-409 | Production builds are produced by EAS with the `production` profile: Android App Bundle (AAB), iOS archive, automatic build-number increment, signed with store credentials held by EAS. | New |
| FR-410 | Production submission is done with EAS Submit to Google Play (internal track first) and App Store Connect (TestFlight first), then promoted. Every store upload uses a new version code or build number. | New |
| FR-411 | Over-the-air updates (EAS Update) ship JavaScript, style and image fixes to production through a `production` channel with a runtime version policy, with the ability to roll back. Native changes always go through a new store build. | New, `[NEEDS CLARIFICATION: Q22, adopt EAS Update]` |
| FR-412 | A minimum supported app version is enforced: if the backend raises it, older apps show an update screen with a store link. | New |
| FR-413 | Separate environments: `development`, `preview` (team testing) and `production`, each with its own EAS environment values. Production builds MUST NOT contain test values (test contest id, game slug filter). | Partial (preview exists), production New |
| FR-414 | The release checklist in `distribution.md` is run for every store submission and its result is kept with the release notes. | New |
| FR-415 | Each release is tagged in git (`v<version>`), has release notes, and records the EAS build ids. | New |
| FR-416 | Supported OS floor and device floor are stated and enforced in the build: Android minimum API level set to the Expo SDK default or higher, iOS minimum set to the Expo SDK default or higher. A lower floor needs an ADR. | New |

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

## 5. Parity rules (fairness)

These restate constitution Article I as testable rules and apply from R2.

- PR-1. The same game, core, ROM, keymapping and anti-cheat limits apply on phone as on web.
- PR-2. Focus loss on phone is counted the same as a tab switch (FR-043, FR-044).
- PR-3. A touch press counts as exactly one input to the engine (FR-041).
- PR-4. The screenshot schedule and the end-of-session pause routine are identical to the website's (FR-031).
- PR-5. If any rule cannot be met on a platform, scored play stays off on that platform until fixed.

## 6. Non-functional requirements

- NFR-001 TypeScript strict mode, lint and type-check clean at every commit.
- NFR-002 Unit tests exist for all pure modules and run in under 60 seconds. Line coverage of pure modules
  (`bridge`, `metrics`, `controls`, `session`, `lib/env`, `lib/playable`) is at least 90 percent, enforced by the
  thresholds in `package.json`; new pure modules are added to that list.
- NFR-003 Crash-free sessions at least 99.5 percent over a rolling 7 days in production (measured by FR-108);
  no crash in a 15-minute session on any device of the matrix before R1a.
- NFR-004 Metric messages: at most one per second per type, each under 1 KB. Screenshots are the only large
  messages and are sent at most three times per session.
- NFR-005 No secret or personal data in the repository, logs, exports or analytics events.
- NFR-006 Cold start to a usable game list under 3 seconds on the low-end phone (recorded in R1a, a gate in R1b).
- NFR-007 Every user-visible error is readable and actionable without a debugger.
- NFR-008 A local Android development build succeeds on a Windows build machine, including native paths over
  260 characters, with no hand edits to `android/`.
- NFR-009 Each screen has a Testing Library test checking its visible text, navigation action and disabled
  states. Device look is checked on a phone.
- NFR-010 App download size for the Android store build under 80 MB and the iOS download under 150 MB, so
  installs are quick on mobile data. Larger needs an ADR.
- NFR-011 Network calls use HTTPS only. The WebView never loads cleartext content.
- NFR-012 The app works on Android and iOS releases that cover at least 90 percent of active devices in the
  launch countries at the time of release (FR-416 states the exact floor).
- NFR-013 Releases do not depend on one person's computer: a production build can be started by anyone with
  the right EAS role, from a clean checkout.

- NFR-014 Every requirement, decision and task ID in the shared documents is defined once, and the documents
  hold no unresolved merge markers. A test checks both, and it runs on every pull request.

## 7. Launch quality bars

Formerly the Phase 1 pass marks. Measured as the Phase 1 method describes, scaled down: the numbers are
a launch gate, not a research study. Sample: each device of the matrix, three games (one per system family:
NES, Mega Drive, arcade), one 15-minute session each, unplugged for battery. William confirms the numbers
(Q7 resolved by this version unless he changes them).

| ID | Measure | Bar to ship (R1b) | Method |
|---|---|---|---|
| PM-1 | Frame rate | Average at least 92 percent of the core's native rate; 1 percent low at least 45 fps for 60 fps cores; no gap over 1 s | In-app frame samples (FR-050) |
| PM-2 | Touch delay | In-app p95 touch-to-paint under 50 ms; the game feels immediate to two testers on the lowest-end device | In-app samples (FR-051) plus tester check |
| PM-3 | Audio | In sync, no crackle, audible after the first tap on iOS | Tester checklist per device |
| PM-4 | Heat | No thermal warning shown by the OS in a 15-minute session; no throttling that drops PM-1 | Tester check; `adb shell dumpsys thermalservice` on Android |
| PM-5 | Battery | Under 12 percent per 15 minutes from 80 percent or more, brightness 50 percent | App battery start and end (FR-053) |
| PM-6 | Score reader (R2 only) | The reader's number equals the number a human reads off the same screenshot | Compare per contest session |
| PM-7 | Load time | Tap to game ready under 5 s on Wi-Fi (median of 5, cold app) | App load time (FR-015) |

### Device matrix (minimum for R1a and R1b)
| Tier | Android | iOS |
|---|---|---|
| Low end | One phone with 3 to 4 GB RAM, more than 3 years old | An iPhone two to three generations old, if the iOS floor allows |
| Recent | One current mid-range or flagship phone (the Samsung SM-S901B is already in use) | One current iPhone |

`[NEEDS CLARIFICATION: Q2, which iPhones the team can borrow; until answered, iOS is verified on the latest device available and the gap is recorded in the release notes]`

### Verdict rule
- ship: every bar met on every device in the matrix.
- fix: a bar missed by up to 20 percent, or on one device only, with a named remedy and owner before launch.
- stop: a bar missed by more than 20 percent, or a structural cause (no audio, game cannot start, crash).
- A stop on any bar blocks R1b on that platform. A stop on a parity rule (section 5) blocks R2 on that platform.

## 8. Edge cases

- Phone call, alarm, notification shade, lock, app switch, rotation during play (FR-044).
- Network loss and recovery mid-session; ROM or emulator files failing to download (FR-018, FR-107).
- Low battery, Battery Saver, thermal warning mid-session.
- Session timer reaching zero while the app is in the background (R2).
- Screenshot upload failing at the end; score reader timing out or returning a non-number (R2).
- Two sessions started quickly in a row; Back gesture during load; WebView process killed by the OS.
- A game disabled by the admin while the catalogue is cached on the device (the next refresh removes it).
- Store review opens the app with no account and with the reviewer account; both must reach every feature.
- Account deleted on one device while signed in on another.
- Backend or website down: the app shows a message and keeps the cached catalogue (FR-079).

## 9. Release checklists

### R0. Internal (status: today, mostly done)
- [x] App runs on the owner's Android phone.
- [x] Internal Android build shared with the team through EAS `preview`.
- [ ] Team has confirmed install and play on at least three different phones (William, Hamza, James).
- [ ] Known issues from the team are in `tasks.md`.

### R1a. Closed beta
- [ ] FR-106 and FR-113 to FR-117, FR-107, FR-108, FR-109 built and tested.
- [ ] Final identifiers set (FR-401), store accounts ready (FR-402), privacy policy live (FR-403).
- [ ] `production` EAS profile builds an AAB and an iOS archive (FR-409); both uploaded to the test tracks (FR-410).
- [ ] Quality bars measured on the device matrix and recorded in the release notes (section 7).
- [ ] Beta testers have the build through Google Play closed testing and TestFlight.

### R1b. Public launch
- [ ] Store listing assets, data disclosures, content ratings and reviewer notes complete (FR-404 to FR-407).
- [ ] No open blocker; every `fix` from section 7 has an owner and a date.
- [ ] Release tagged and notes written (FR-415); OTA channel and rollback tested (FR-411).
- [ ] Google Play production staged rollout started at a small percentage and watched on crash rate (NFR-003).
- [ ] App Store version submitted for review with manual release, then released after approval.

### R2 and R3
Defined when their clarifications are answered. Each gets its own checklist in this section.

## 10. Dependencies and assumptions

| # | Dependency | Owner | Needed by |
|---|---|---|---|
| D1 | A flagged test contest with zero entry fee, and its ID | Hamza | R2 start |
| D2 | Test accounts, shared through a password manager, and a reviewer account for the stores | Hamza | R1a |
| D3 | Mobile route `/m/play/:gameSlug?contest=:id` wrapping player and anti-cheat, plus the page bridge for `app:state`, touch input counting and `anticheat:verdict` | Hamza | R2 start |
| D4 | Confirmation that `upload-screenshot` and the score reader accept calls from the app | Hamza | R2 start |
| D5 | Real devices for the matrix (section 7), including at least one iPhone | Danjuma, William | R1a |
| D6 | Apple Developer Program membership held by the company | William | Before the first iOS build |
| D7 | EAS account `arcadechamps` with team roles for release builds | Danjuma | Done |
| D8 | `game-frame.html` honours `vgamepad=0` to hide EmulatorJS's gamepad (Stage 2) | Hamza | Before Stage 2 becomes default |
| D9 | Google Play Console account held by the company, with the app created | William | Before the first Play upload |
| D10 | Backend path to delete an account and its personal data (FR-115) | Hamza | R1a |
| D11 | Website pages for privacy policy, terms and support (FR-403) | Hamza, William | R1a |

Assumptions: the website's frame page can be loaded top-level in a WebView; EmulatorJS loads from its public CDN;
the Supabase anon key is publishable by design; the web admin stays the single source of truth for games.

Store facts to verify at submission time (policies change, and these notes are not a substitute for the
current store pages): an Apple Developer Program fee and a one-off Google Play registration fee apply; a new
personal Google Play developer account may be required to run a closed test with a minimum number of testers
for a minimum number of days before production access is granted (company accounts may be exempt); Apple
requires in-app account deletion when accounts can be created; Google Play requires an in-app and a web way to
request deletion; real-money and prize contests need extra approval and regional restrictions on both stores.

## 11. Clarifications

### Open

| ID | Question | Owner | Blocks |
|---|---|---|---|
| Q2 | Which iPhones are available for the device matrix, and which iOS floor do we support? | William | iOS verification |
| Q5 | Where does touch-to-input counting live: the page, or the injected shim? (FR-041) | Hamza | FR-041, R2. **Answered 21 Dec 2026 (Hamza): in the page, at EmulatorJS `simulateInput` (FR-093).** |
| Q6 | How is iPhone thermal state checked without a Mac (Mac with Instruments, or a small native module with an ADR)? | Danjuma | PM-4 on iPhone (tester check meanwhile) |
| Q12 | How does a tester choose Stage 2 and turn sampling off without a player step: build flag, EAS environment value or a hidden tester screen? | Danjuma | FR-024, FR-056, Stage 2 trial |
| Q13 | What are the contest rules and data (states, entry, rankings source) for R2, and which website tables and functions does the app read? | Hamza, William | FR-201 to FR-204 |
| Q14 | How is account deletion done on the backend (edge function, soft delete, retention of contest records)? | Hamza | FR-115 |
| Q15 | Will the app ever take money or pay prizes? If yes: which countries, which licences, which payment route, what store approvals? This is a legal and business decision. | William, legal | FR-301, FR-302, all of R3 |
| Q16 | Is R2 (free scored contests) allowed in the stores without gambling or prize-contest approval? | William, legal | R2 launch |
| Q17 | Which crash reporting and analytics tools (and consent approach)? | Danjuma, William | FR-108, FR-109 |
| Q18 | Final application identifiers. Proposal: `com.arcadechamps.app` for both stores. Cannot change after the first store upload. | William | FR-401, first store build |
| Q19 | Which legal entity owns the store accounts, and who holds the Account Holder and Admin roles? | William | FR-402, D6, D9 |
| Q20 | Who writes and hosts the privacy policy and terms, and what does the backend collect (data inventory)? | William, Hamza | FR-403, FR-404 |
| Q21 | Store listing copy, screenshots and support contact. Does the team want a preview video? | William | FR-406 |
| Q22 | Adopt EAS Update for over-the-air fixes? (Recommended: yes, with a rollback plan.) | Danjuma | FR-411 |
| Q23 | Launch countries, and any country to exclude. | William | Store availability, FR-404 |
| Q24 | Target dates for R1a and R1b. | William | Planning |

### Resolved

| ID | Answer |
|---|---|
| Q1 | The test games are no longer a fixed four: the app lists every active, playable game from the web admin. The device matrix uses one game per system family (section 7). |
| Q3 | Hosted route versus bundled page: hosted first (ADR-002). |
| Q4 | Backend work needed: D1 to D4, D10, D11. |
| Q7 | Pass marks are replaced by the launch quality bars in section 7; William may change the numbers. |
| Q8 | Practice is free with no sign-in. Sign-in is for contests and profile. The frame page is served from the public site `www.arcadechamps.com`; `play.arcadechamps.com` is behind a login and cannot load in a WebView. |
| Q9 | Contests and rankings are visual only in Release 1 (FR-074, FR-075). |
| Q10 | The three uploaded Stitch images are out of scope. |
| Q11 | Neutral copy in Release 1: no prize, money, entry-fee wording. Final wording for R2 and R3 follows Q15 and Q16. |
| Legal | Rights to the games and store policy questions that touch money are tracked as Q15 and Q16. Game licence and rights questions remain with the legal team and are not tracked here. |

## 12. Review and acceptance checklist

- [ ] Every FR, NFR and PM has an ID, is testable, and has an owner.
- [ ] No `[NEEDS CLARIFICATION]` remains on work that is about to start.
- [ ] Each release stage has an exit gate and a checklist.
- [ ] The constitution check in `plan.md` passes.
- [ ] William approves the release stages (section 3) and the quality bars (section 7).

## 13. What changed from v0.2

1. The purpose moves from "can it work" to "ship it": Phase 1 proved the games run on phones, so the go or
   no-go review, pass-mark study, test plan and results template are retired.
2. Release stages R0 to R3 replace "Phase 1". Money (R3) and contests (R2) are separated from a first free
   release (R1) so the stores can approve the simple app first.
3. New requirement groups: accounts (FR-106, FR-107 and FR-113 to FR-117), diagnostics for production (FR-108 to FR-109), store
   readiness and release (FR-401 to FR-416), contests and money (FR-2xx and FR-3xx, all blocked), and
   accessibility and display (FR-110, FR-111).
4. Q1 and Q7 are resolved by the new scope; Q12 stays open; Q13 to Q24 are new.
5. Existing IDs FR-001 to FR-081, NFR-002 to NFR-009 and PM-1 to PM-7 keep their meaning so code comments
   and tests still trace. Where a requirement changed, its row says so.

Renumbered 30 Dec 2026 to merge the play page work: the account requirements FR-101 to FR-105 of version 1.0 are now FR-113 to FR-117, and plan ADR-010 and ADR-011 are now ADR-016 and ADR-017. FR-100 to FR-105 and ADR-010 and ADR-011 belong to the play page and server sessions.
