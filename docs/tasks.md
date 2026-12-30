# Arcade Champs Mobile: Tasks (Development and Store Launch)

Version 1.0 · 20 Dec 2026 · Implements [plan.md](plan.md) · Requirements in [spec.md](spec.md)

Tick a box when the task's acceptance is met. `[P]` means it can run beside other tasks. `(test-first)` means the
test is written and seen failing before the code. `(device)` needs a real phone. `(blocked: Q..)` waits for an
answer in spec section 11; do not start it.

---

## Done (condensed from Phase 1, tasks T-01 to T-67)

Everything below is built, tested and, where a phone was needed, run on the owner's Android phone. History of
each is in git.

- [x] Project setup: Expo SDK 58, Jest, strict TypeScript, lint, coverage thresholds, `.env.example`, EAS project.
- [x] Pure logic, test-first: config parsing, bridge schemas, navigation allowlist, URL builders, commands and
  session injection, shim, statistics, `SessionLog`, session schedule, key map, layouts, placement, touch tracker,
  recovery log. (FR-003, FR-012 to FR-016, FR-021 to FR-023, FR-031 to FR-034, FR-042 to FR-044, FR-050 to FR-055)
- [x] App shell and play flow: Supabase client, sign-in (idle), game list, play screen (landscape, keep-awake,
  WebView, allowlist, shim, load timeout, back confirmation), frame-mode session flow, screenshots and score
  reader, Stage 2 overlay, sign-up human check, device-lock hook, no choice step before play.
  (FR-001 to FR-005, FR-010 to FR-018, FR-024, FR-030 to FR-034, FR-060, FR-061)
- [x] Menu redesign and catalogue: splash, onboarding, dashboard, Free Play, Contests and Rankings (visual only),
  design tokens, fonts, contrast and copy guards, shared catalogue store, thumbnails, top scores, practice without
  sign-in. (FR-070 to FR-081, NFR-009)
- [x] Control extras (up to three extra buttons per layout). (FR-022)
- [x] Contract fixtures from the website's frame page, with drift check. (Plan, contract layer)
- [x] Android preview build on EAS, installed on the owner's Samsung phone and shared with the team as an
  internal APK link. (R0)
- [x] Real logo applied to icon, splash and header; display name set to "Arcade Champs". (FR-071)
- [x] Terminal helper `npm run kill-port`. (NFR-008 neighbour, developer tooling)
- [x] Install-and-distribute guide for EAS builds (now `distribution.md`).

---

## Stage R0. Close out internal testing

- [ ] L-01 (device) Collect install and play results from William, Hamza and James on their own phones: model, OS,
  installs yes or no, first game opens yes or no, what broke. Add each finding below as an `L-` task or a defect
  line. R0 exit. (Spec section 9, R0)
- [ ] L-02 (device) Run the first-launch onboarding check on a fresh install: three steps, Skip and Start Playing
  reach the dashboard, the next cold start skips onboarding. FR-076.
- [ ] L-03 (device) Layout check at 360, 390 and 430 pt widths on emulator or phone; touch targets at least 48 pt;
  play screen unchanged. FR-077, FR-078.
- [ ] L-04 (device) Stage 1 gamepad: every mapped button works for one game per system family (NES, Mega Drive,
  arcade). FR-020.
- [ ] L-05 (device) Interruption matrix on one phone: call, notification shade, lock, app switch, rotation; compare
  app-side and page-side focus events. FR-044.
- [ ] L-06 (device) Sign-up check on each team phone; record whether the human check works in the WebView.
  FR-060, FR-061.

- [x] L-07 (test-first) Our own web games are playable in the app, starting with Pinball: Deep Space: `lib/ownGames.ts`,
  play URL, shim site page, upright lock, Exit row. 16 new tests. FR-112, FR-005, FR-010.
- [ ] L-08 (device) Pinball: Deep Space on one Android phone and one iPhone: opens upright, sound, both flippers at
  once, app switch pauses it, frame rate, Exit. FR-112. 30 Dec 2026: owner reports it works and is fast on Android (build `080210cd`); iPhone and the itemised checks still open.

## Stage R1a. Build the launch app

### A. Decisions that unblock work (owner, not code)
- [ ] L-10 William answers Q18 (final identifiers), Q19 (store account owner), Q23 (countries) and Q24 (dates).
  Record the answers in spec section 11 and plan ADR-015.
- [ ] L-11 Danjuma answers Q22 (EAS Update) and, with William, Q17 (crash and analytics tools).
- [ ] L-12 Hamza answers Q14 (account deletion path) and gives D2 (reviewer account), D10, D11.
- [ ] L-13 William and Hamza answer Q20 (privacy policy and terms owner, data inventory) and Q21 (listing copy,
  screenshots).

### B. Foundations (code)
- [ ] L-20 (test-first) Environment rule: production builds ignore the test contest id and the game slug filter;
  new `EXPO_PUBLIC_APP_ENV`. `lib/env.ts`, `lib/env.test.ts`. FR-003, FR-413.
- [ ] L-21 `eas.json`: add `production` profile and `channel` entries, `cli.appVersionSource: "remote"`, seed the
  current version numbers with `eas build:version:set`, create the EAS `production` environment with publishable
  values only. FR-409, FR-413, ADR-012.
- [ ] L-22 (blocked: Q18) Set final Android package and iOS bundle identifier in `app.json`; bump `version` to the
  first store version. FR-401, ADR-015.
- [ ] L-23 `npx expo-doctor` and a clean production Android export pass; fix findings. NFR-001.
- [ ] L-24 Remove or reword the remaining "Phase 1" and "test build" wording in comments and visible text
  (`app/login.tsx`, `play/usePlaySession.ts`, `onboarding/steps.test.ts`, `ui/copyGuard`, `ui/contestsRankings.test`).
  Behaviour stays the same; the copy guard rule for R1 stays. FR-070, ADR-009.

- [x] L-25 (test-first) Guard against clashing work: rules in `AGENTS.md`, `build/docIds.ts` with its test, and a pull
  request check in `.github/workflows/checks.yml` (first run pending the push). NFR-014.

### C. Accounts and profile
- [ ] L-30 (test-first) Chunked secure-storage adapter (pure chunking and migration logic) and wiring into the
  Supabase client; one-time move of an old AsyncStorage session. `auth/secureStorage.ts`. FR-106, ADR-005.
- [ ] L-31 Sign-up flow using the human check, with success and failure states. FR-113, FR-060.
- [ ] L-32 Password reset by email. FR-114.
- [ ] L-33 (blocked: Q14, D10) Delete-account call and confirmation dialog; sign-out and local clear. FR-115.
- [ ] L-34 Profile screen with display name, sign-out, delete account, version, Terms, Privacy Policy, share
  diagnostic log; reachable from the dashboard and the bottom bar. Screen test first. FR-117, FR-054, NFR-009.
- [ ] L-35 Production play-end card: short result card in store builds; full summary stays in the log.
  FR-055, FR-054.

### D. Reliability and diagnostics
- [ ] L-40 (test-first) Offline detection on the play screen with Retry and recovery. `FR-107`.
- [ ] L-41 (blocked: Q17) Crash and error reporting through `release/reporting.ts`, with a test that proves no
  personal field is sent. FR-108, ADR-014.
- [ ] L-42 (blocked: Q17) Analytics events from plan 3.8 through the same wrapper. FR-109.
- [ ] L-43 (test-first, blocked: Hamza endpoint) Minimum-version check and update screen; fail open. FR-412.
- [ ] L-44 (blocked: Q22) Install `expo-updates`, run `eas update:configure`, set runtime version policy and
  channels; test a preview update and a rollback. FR-411, ADR-013.
- [ ] L-45 Accessibility and display pass: labels on every control, large-text check to 130 percent, TalkBack and
  VoiceOver walk through of menus. FR-110, FR-111.
- [ ] L-46 (blocked: Q12) Tester setting for Stage 2 and sampling off. FR-024, FR-056.

### E. Store readiness (documents and assets)
- [ ] L-50 (blocked: Q20) Data inventory in `docs/store-listing.md`; answers for Google Data safety and Apple
  privacy. FR-404.
- [ ] L-51 (blocked: Q20, D11) Privacy policy, terms and support pages live on the website; links in the app.
  FR-403, FR-117.
- [ ] L-52 Content rating questionnaires drafted for both stores. FR-405.
- [ ] L-53 (blocked: Q21) Listing copy, icon, feature graphic, screenshots per required size, support contact in
  `store/`. FR-406.
- [ ] L-54 Review permissions in the generated Android manifest and iOS usage strings; remove anything unused.
  FR-408.
- [ ] L-55 Reviewer notes and the reviewer account instructions (store consoles only). FR-407.

### F. Store accounts and first builds
- [ ] L-60 (blocked: Q19, D6, D9) Apple Developer Program and Google Play Console accounts under the company with
  two Admins each; create the app records. FR-402.
- [ ] L-61 Create the Google Play service account and App Store Connect API key; assign them to the EAS project.
  FR-410.
- [ ] L-62 (blocked: L-22, L-60, L-61) First production builds: `eas build --platform all --profile production`.
  FR-409.
- [ ] L-63 (blocked: L-62) EAS Submit to Play internal track and to TestFlight; install from both on real phones.
  FR-410.

### G. Quality gate for the beta
- [ ] L-70 (device) Device matrix runs (spec section 7): one low-end and one recent Android, and the iPhones from Q2;
  record PM-1 to PM-5 and PM-7 in `docs/releases.md`. R1a exit.
- [ ] L-71 (device) Control baseline on at least one phone: the same game in Chrome versus the app, to separate
  WebView cost from emulator cost. (Constitution Art. III)
- [ ] L-72 (device) Interruption matrix repeated on iPhone. FR-044.
- [ ] L-73 Closed beta: Google Play closed testing and TestFlight with invited testers; collect defects; fix.
  R1a exit.

## Stage R1b. Public launch

- [ ] L-80 Store submission checklist run (`distribution.md`) with results saved in `docs/releases.md`. FR-414.
- [ ] L-81 Google Play production, staged rollout at a small percentage, crash rate watched (NFR-003). FR-410.
- [ ] L-82 App Store submission with manual release; release after approval. FR-410.
- [ ] L-83 Tag `v<version>`, write release notes, record build ids and store release ids. FR-415.
- [ ] L-84 Post-launch watch: crash rate, reviews, first-session funnel, support mailbox; hotfix route tested
  (OTA for JS, store build for native). NFR-003, FR-411.

## Stage R2. Scored contests (not started)

All blocked until their clarifications are answered and the markers are removed. Do not plan in detail yet.

- [ ] L-90 (blocked: Q13, Q16) Contest rules, data and store-policy decision.
- [ ] L-91 (blocked: D1, D3, D4, Q5) Hosted mode against the test contest; scored frame-mode session check;
  anti-cheat verdict observed; touch counting proven. FR-040 to FR-044, FR-202.
- [ ] L-92 (blocked: L-91) Contest list, entry, result screen, live rankings. FR-201, FR-203, FR-204.
- [ ] L-93 (blocked: L-91) Score reader parity check (PM-6) and parity rules PR-1 to PR-5 on each platform.

## Stage R3. Money (not started)

- [ ] L-95 (blocked: Q15) Legal and store route for entry fees and prizes. FR-301, FR-302.

---

## Phase 5. Play page, anti-cheat and backend (owner Hamza, added 21 Dec 2026)

- [x] T-70 Play page `play-page/` (EmulatorJS 4.2.3 pinned, contest lockdown, input and touch telemetry, frame samples, end-of-session pause, overlay key mapping, optional recording) and contract `docs/bridge-contract.md`. 27 tests in `bridge/playPage.test.ts` with fixture `bridge/fixtures/playPage.ts`. Note: tests were written alongside the code, not first. FR-090 to FR-097. Device check pending.
- [ ] T-71 (device) Deploy `play-page/` to Cloudflare Pages; run practice sessions on the Lean and Mid phones; read `ac_hello` (WASM, captureStream, MediaRecorder) and the press counts. FR-090, FR-093, FR-094.
- [x] T-72 `mobile` schema migration, migration runner with its own version table, and a guard that rejects SQL outside the `mobile` schema. Files only, not applied. `backend/db/`. FR-100 to FR-105 groundwork.
- [x] T-73 Edge Functions `mobile-session` (start, heartbeat, upload, recording-url, submit, status) and `mobile-finalize`, database functions (0002), 5-minute schedule (0003), rule engine and server score reading. Tests: SQL suite (`backend/db/tests`), 28 Deno tests including a full flow on a real Postgres (`backend/test-all.sh`). Not deployed. FR-100 to FR-105.
- [ ] T-74 Score reader copy for mobile in n8n (same steps as the website's workflow, plus a check of the `x-mobile-secret` header), called only by the server. FR-103.
- [ ] T-77 (needs Hamza's go-ahead) Deploy: buckets (`backend/supabase/scripts/create-buckets.ts`), migrations 0001 to 0003 (`backend/db/migrate.sh`), `MOBILE_*` secrets, the two functions. Website check before and after. backend/README.md.
- [ ] T-75 (Danjuma) Shim and zod schemas for `ac_*` messages; base URL and allowlist for the play page; stop counting raw `touchstart` as inputs. bridge-contract section 7.
- [ ] T-76 (Danjuma) Replace `createSessionRow`, `uploadScreenshotWithRetry`, `readScore`, `finishSessionRow` with the `mobile-session` API (bridge-contract section 9). Note: `session/scoreReader.ts` turns a failed read into 0; the website and the server now use null. FR-100 to FR-103.

## Dependencies between open work

```
L-10..L-13 (decisions) ─┬─ L-22 ─┐
                        ├─ L-33  ├─ L-62 ─ L-63 ─ L-70 ─ L-73 ─ L-80 ─ L-81/L-82 ─ L-83 ─ L-84
L-20, L-21, L-30..L-32, ├─ L-41/L-42, L-44
L-34, L-35, L-40, L-45 ─┘
L-50..L-55 ─────────────────────────────────┘
L-60, L-61 ─────────────────────────────────┘
```

R0 tasks L-01 to L-06 can run now, beside the decisions.

## Definition of done (per task, from constitution Art. V)

1. Tests for new pure logic written first and seen failing.
2. `npm run typecheck`, `npx expo lint` and `npm test` pass.
3. Device-facing acceptance has been run on a phone, or the task stays open or is marked "pending device".
4. The commit message names the requirement IDs.
5. The status box is ticked in this file, and any new open question is added to spec section 11.
