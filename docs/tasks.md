# Arcade Champs Mobile: Phase 1 Tasks

Version 0.2 · 15 Dec 2026 · Derived from [plan.md](plan.md). Requirement IDs refer to [spec.md](spec.md).

Legend: `[x]` done and verified by tests or checks listed · `[ ]` open · `[P]` can run in parallel ·
`(test-first)` tests written and seen failing before the code · `(device)` needs a real phone ·
`(blocked: X)` waiting on X.

Verification state at 15 Dec 2026: 194 tests pass (22 suites), `tsc --noEmit` clean, `expo lint`
clean, Android bundle builds with `expo export`, coverage over pure modules 98.5 percent statements.
Nothing has been run on a phone yet.

---

## Phase 0. Setup

- [x] T-01 Expo SDK 58 project in `mobile-dev/arcade-champs-app`, git repo, template sample code removed.
- [x] T-02 Install dependencies with `npx expo install` (plan section 1).
- [x] T-03 Jest (`jest-expo`), `tsc`, `expo lint`, coverage thresholds in `package.json`. (NFR-001, NFR-002)
- [x] T-04 `.env.example` with placeholders, `.env` ignored by git. (Art. VII)
- [x] T-05 `eas.json` with `development` and `preview` internal APK profiles.
- [x] T-06 Constitution, spec, plan, tasks, test plan, results template in `docs/`.

## Phase 1. Foundations, pure logic (all test-first)

- [x] T-10 [P] Config parsing and validation. FR-003, FR-016. `lib/env.ts`
- [x] T-11 [P] Bridge message schemas, size cap, token-field rejection. FR-040, FR-050, FR-051, Art. VI. `bridge/messages.ts`
- [x] T-12 [P] Navigation allowlist, look-alike host defence. FR-013. `bridge/allowlist.ts`
- [x] T-13 [P] Play URL builders (frame, hosted, `vgamepad`). FR-014. `bridge/url.ts`
- [x] T-14 [P] Command scripts and session injection with escaping. FR-012, Art. VI.3. `bridge/commands.ts`, `bridge/sessionInjection.ts`
- [x] T-15 In-page shim: legacy translation, fps and gaps, touch delay, focus mapping, synthetic input, end-of-session drop. FR-042, FR-043, FR-050, FR-051. `bridge/shim.ts`
- [x] T-16 [P] Statistics and in-app pass marks. FR-055, PM-1, PM-2, PM-5, PM-7. `metrics/stats.ts`
- [x] T-17 [P] `SessionLog` v1 schema, builder, file name. FR-052 to FR-054. `metrics/sessionLog.ts`, `metrics/export.ts`
- [x] T-18 [P] Session schedule (T-15, T-10, end), screenshot assessment and retry, score normalisation, app-state mapping. FR-016, FR-031, FR-032, FR-033, FR-034, FR-043. `session/*`
- [x] T-19 [P] Key map, layouts, placement with safe areas, multi-touch tracker. FR-021 to FR-023. `controls/*`
- [x] T-20 [P] Interrupted-session recovery log. FR-054. `session/recovery.ts`

## Phase 2. App shell and play flow (US1, US2, US3, US4, US9 groundwork)

- [x] T-21 Supabase client with AsyncStorage and a visible configuration-error screen. FR-001. `lib/supabase.ts`, `app/_layout.tsx`
- [x] T-22 Sign-in screen and auth provider, now idle (not gated; needed for contest entry, T-48). FR-001, FR-002. `auth/AuthProvider.tsx`, `app/login.tsx`
- [x] T-23 Game list from `games`, filtered by test slugs, recovered-session banner. FR-003, FR-054. `app/index.tsx`
- [x] T-24 Play screen: landscape lock, keep-awake, WebView with allowlist and injected shim, load timeout, back confirmation, HUD. FR-010 to FR-018. `app/play/[slug].tsx`, `play/usePlaySession.ts`
- [x] T-25 Setup card (control stage, metrics switch) and summary card with pass-mark indicators, share. FR-024, FR-054 to FR-056. `play/SetupCard.tsx`, `play/SummaryCard.tsx`
- [x] T-26 Frame-mode session flow: session row, screenshots 1 to 3 with retry, score reader, final log. FR-030 to FR-034. `session/sessionApi.ts`
- [x] T-27 Native control overlay (Stage 2) with haptics and multi-touch. FR-021, FR-023. `controls/ControlsOverlay.tsx`
- [x] T-28 Sign-up human check in the WebView, system browser fallback, outcome note. FR-060, FR-061. `app/signup-check.tsx`
- [x] T-29 Android bundle builds (`expo export --platform android`).

## Phase 3. Needs a phone or the backend

- [ ] T-30 (device) First development build with `eas build --profile development --platform android`; install on an emulator and one real phone. Fill `results.md` device table. D5, D7.
- [ ] T-31 (device) Frame mode: load Tetris, confirm `page:ready`, a log file, correct landscape and keep-awake. US2.
- [ ] T-32 (device) Stage 1: confirm the EmulatorJS gamepad appears and every mapped button works for each test game. FR-020.
- [x] T-33 Extra buttons: first three `keymap.extras` map to spare slots x1 to x3 in every layout, drawn with a short action label (for example GEAR). FR-022. `controls/keymap.ts`, `controls/layouts.ts`. Placement on a real screen still needs a phone check in T-34.
- [ ] T-34 (device) Stage 2 trial with D8 in place; record delay and feel per game. FR-024, US8.
- [ ] T-35 (device) First measurements per test plan sections 4 to 8 on one low-end and one recent Android phone. US4, PM-1 to PM-7.
- [x] T-36 Contract fixtures: messages as `game-frame.html` posts them, run through the shim into `parsePageMessage`, plus a drift check that reads the website file when it is present (`WEB_REPO_PATH` or the sibling checkout). Plan section 9. `bridge/fixtures/gameFrame.ts`, `bridge/contract.test.ts`
- [x] T-37 Screen tests with Testing Library for the setup card (stage and metrics choices, start and exit) and the summary card (numbers, pass marks, warnings, share). NFR-002. The auth gate redirect needs the router and stays a device check in T-31.
- [ ] T-48 (blocked: contest entry design) Require sign-in only when entering a contest; practice stays free. FR-001, FR-004.
- [x] T-47 Practice without sign-in (spec Q8): game list shows every active game from the web admin, unplayable games (no ROM, custom core) are greyed with the reason, sessions run as practice, frame page served from `www.arcadechamps.com`, EmulatorJS starts on load so the 20 s limit covers no second tap (verified on the Lean_Phone emulator: Contra reaches page:ready in about 7 s). FR-001 to FR-005, FR-015. `app/index.tsx`, `app/_layout.tsx`, `lib/playable.ts`, `bridge/shim.ts`
- [ ] T-38 (blocked: D1) Scored frame-mode session against the test contest; verify the row, three screenshots and the reader result. US5, PM-6.
- [ ] T-39 (blocked: D3, Q5) Hosted mode: `/m/play/:slug`, session injection check, `anticheat:verdict`, touch counting. FR-040, FR-041, FR-043, FR-044, US6.
- [ ] T-40 (device) Interruption matrix: call, notification shade, lock, app switch, rotation; compare app-side and page-side focus events. FR-044.
- [ ] T-41 (device) Sign-up check on each phone; record outcome notes. FR-060, FR-061, US7.
- [ ] T-42 (blocked: Q6) Thermal on iPhone: choose Mac and Xcode Instruments, or write an ADR and a small native module. PM-4.
- [ ] T-43 (blocked: D6, Q2) iOS development build and the same device runs. R2, R6.
- [ ] T-44 Control baseline: same games in Chrome on the same Android phones with the shim pasted in over remote debugging; record in `results.md`. Art. III.3.
- [ ] T-45 Metrics-off overhead run per phone. FR-056, R7.
- [ ] T-46 Review pack: `results.md` complete, evidence linked, go or no-go recommendation, ADR-002 decision (bundled page). US9.

## Phase 4. Menu redesign (plan section 11; FR-070 to FR-078, NFR-009)

- [x] T-49 Expo Router v58 docs read (native tabs, Link, Redirect). No tabs API used: plain Stack plus a custom bottom bar (plan 11.1). (no code)
- [x] T-50 (test-first) Palette in `src/ui/theme.ts` (Stitch values, same key names); WCAG ratio helper `ui/contrast.ts`, 4 tests. FR-070, NFR-002.
- [x] T-51 [P] (test-first) Copy guard `ui/copyGuard.ts`, 4 tests. Checked on onboarding text by test; dashboard and Free Play copy checked by hand only. FR-070, FR-074.
- [x] T-52 [P] (test-first) Onboarding "seen" flag `onboarding/seen.ts`, 7 tests incl. storage failure. FR-076.
- [x] T-53 Fonts Alata, Instrument Sans, Spline Sans Mono from `@expo-google-fonts/*` (OFL), loaded with `useFonts` in the root layout; native splash held until loaded. FR-070, plan 11.5a.
- [x] T-54 Splash (`app/index.tsx`): placeholder logo with one label, "Enter Arcade" and "Browse Free Games". FR-071.
- [x] T-55 Onboarding (`app/onboarding.tsx`): three steps, Skip, Next, Start Playing. Shows only on first launch. No animation is used, so reduced motion needs no code. FR-076, FR-077.
- [~] T-56 Dashboard (`app/dashboard.tsx`) and bottom bar (`ui/BottomNav.tsx`) with Home and Free Play. Contests and Rankings join the bar with T-58. FR-072, FR-077.
- [x] T-57 Free Play (`app/free-play.tsx`): game list moved from the old index, same FR-003 query and playable filter, plus title search (`lib/gameFilter.ts`, 4 tests). FR-073, FR-003.
- [x] T-58 (test-first) Contests (`app/contests.tsx`, disabled "Not open yet" entry) and Rankings (`app/rankings.tsx`, fixed TEST fixtures, marked TEST DATA), both in the bar. Visual only (Q9, answered 18 Dec 2026). Neutral copy; Q11 wording still for William. 8 tests in `ui/contestsRankings.test.tsx`. FR-074, FR-075, FR-077. Device check pending.
- [x] T-59 Screen flow tests `onboarding/flow.test.tsx` (7 tests: splash routing, onboarding steps, skip, storage failure). Written after the screens, so not test-first for those screens. NFR-009.
- [ ] T-60 Layout check at 360, 390 and 430 pt, touch targets at least 48 pt, play screen unchanged. FR-077, FR-078. Open: needs a phone or emulator (pending device).
- [x] T-61 (test-first) Shared game catalogue: `lib/catalog.ts` (19 tests) and `lib/catalogStore.ts` (10 tests): one shared request, device copy, 10-minute freshness, pull to refresh, play screen reads the cache first. FR-079.
- [x] T-62 Thumbnails from the `game-thumbnails` bucket via the image render endpoint, `expo-image` disk cache, first six prefetched; top score and player from `get_global_leaderboard`. FR-080, FR-081.
- [x] T-63 Screens restyled to the design (splash auto-advance, onboarding art, dashboard hero, stats, featured game, carousel, Free Play cards, platform chips, icon tab bar). Screen tests `ui/menus.test.tsx` (8 tests, incl. copy guard on rendered text). Checked on the Lean_Phone emulator (360 dp) for onboarding, dashboard and Free Play. FR-070, NFR-009.
- [x] T-64 (test-first) Onboarding step 3 no longer promises live rankings: title "Chase the Top Scores", body points at the per-game top score (FR-081). Live rankings are not read in Phase 1 (FR-075). Test added to `onboarding/steps.test.ts`, seen failing first. FR-075, FR-076.
- [x] T-66 (test-first) Play screen device lock moved to `play/useDeviceLock.ts`: skipped on web, failures logged not thrown. Fixes uncaught keep-awake and orientation errors seen in the web preview. 5 tests. FR-010, FR-011.
- [x] T-67 (test-first) Remove the controls and metrics choice step from the player flow (FR-024 amended). The session starts on arrival with Stage 1 and sampling on. 2 tests in `play/playFlow.test.tsx`, seen failing first. Device check pending. Blocks T-34 and T-45 until Q12 is answered. FR-024, FR-056.
- [ ] T-65 (device) First-launch onboarding on a real phone: fresh install shows three steps, Skip and Start Playing both reach the dashboard, and the next cold start skips onboarding. Clear app data before the check. Marks T-60's onboarding part. FR-076.

## Phase 5. Play page, anti-cheat and backend (owner Hamza, added 21 Dec 2026)

- [x] T-70 Play page `play-page/` (EmulatorJS 4.2.3 pinned, contest lockdown, input and touch telemetry, frame samples, end-of-session pause, overlay key mapping, optional recording) and contract `docs/bridge-contract.md`. 27 tests in `bridge/playPage.test.ts` with fixture `bridge/fixtures/playPage.ts`. Note: tests were written alongside the code, not first. FR-090 to FR-097. Device check pending.
- [ ] T-71 (device) Deploy `play-page/` to Cloudflare Pages; run practice sessions on the Lean and Mid phones; read `ac_hello` (WASM, captureStream, MediaRecorder) and the press counts. FR-090, FR-093, FR-094.
- [x] T-72 `mobile` schema migration, migration runner with its own version table, and a guard that rejects SQL outside the `mobile` schema. Files only, not applied. `backend/db/`. FR-100 to FR-105 groundwork.
- [x] T-73 Edge Functions `mobile-session` (start, heartbeat, upload, recording-url, submit, status) and `mobile-finalize`, database functions (0002), 5-minute schedule (0003), rule engine and server score reading. Tests: SQL suite (`backend/db/tests`), 28 Deno tests including a full flow on a real Postgres (`backend/test-all.sh`). Not deployed. FR-100 to FR-105.
- [ ] T-74 Score reader copy for mobile in n8n (same steps as the website's workflow, plus a check of the `x-mobile-secret` header), called only by the server. FR-103.
- [ ] T-77 (needs Hamza's go-ahead) Deploy: buckets (`backend/supabase/scripts/create-buckets.ts`), migrations 0001 to 0003 (`backend/db/migrate.sh`), `MOBILE_*` secrets, the two functions. Website check before and after. backend/README.md.
- [ ] T-75 (Danjuma) Shim and zod schemas for `ac_*` messages; base URL and allowlist for the play page; stop counting raw `touchstart` as inputs. bridge-contract section 7.
- [ ] T-76 (Danjuma) Replace `createSessionRow`, `uploadScreenshotWithRetry`, `readScore`, `finishSessionRow` with the `mobile-session` API (bridge-contract section 9). Note: `session/scoreReader.ts` turns a failed read into 0; the website and the server now use null. FR-100 to FR-103.

## Dependencies between open tasks

```
T-30 ─ T-31 ─ T-32 ─ T-35 ─ T-44 ─ T-45 ─ T-46
           └─ T-34 (needs D8)           ▲
T-38 (needs D1) ─ T-40 (needs D3) ─ T-39 ┘
T-41, T-36, T-37, T-33 can run beside T-35
```

## Definition of done (per task, from constitution Art. V)

1. Tests for new pure logic written first and seen failing.
2. `npm run typecheck`, `npx expo lint` and `npm test` pass.
3. Device-facing acceptance has been run on a phone, or the task stays open or is marked "pending device".
4. The commit message names the requirement IDs.
