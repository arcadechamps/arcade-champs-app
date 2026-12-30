# Arcade Champs Mobile: Implementation Plan (Development and Store Launch)

Version 1.0 · 20 Dec 2026 · Implements [spec.md](spec.md) v1.0 · Governed by [constitution.md](constitution.md)

This file says HOW. Requirement IDs refer to `spec.md`. Store and EAS facts below were read from the Expo docs on
20 Dec 2026 (submit, eas.json, app versions, EAS Update). Re-read them before the first store build: Expo
changes between SDK releases (AGENTS.md).

---

## 1. Technical context

| Item | Choice |
|---|---|
| Framework | Expo SDK 58 (React Native 0.88, React 19.3), managed workflow with continuous native generation |
| Language | TypeScript 6, `strict: true` |
| Routing | Expo Router, routes in `src/app/` |
| Backend | Existing Supabase project (auth, `games`, `game_sessions`, `upload-screenshot`, `get_global_leaderboard`) |
| Emulator host | `react-native-webview` loading the website's pages |
| Validation | `zod` for every page-to-app message and stored log |
| Tests | `jest` with `jest-expo`, Testing Library |
| Builds | EAS Build in the cloud (the dev machine is Windows, so iOS is cloud-only) |
| Store upload | EAS Submit (Google Play, App Store Connect) |
| Updates | EAS Update, channel `production` (pending Q22) |
| Targets | Android and iOS, phones in landscape for play and portrait for menus |

Dependencies added for launch (constitution Art. VIII.2, one-line justification each):

| Package | Why | Req |
|---|---|---|
| `expo-secure-store` | Hardware-backed storage for the auth session, via a chunked adapter (Supabase sessions exceed its size limit) | FR-106 |
| `expo-updates` | Over-the-air JavaScript fixes and rollback | FR-411 |
| `expo-application` | Read the store version and build number for the profile screen and the minimum-version check | FR-117, FR-412 |
| `expo-network` (or `@react-native-community/netinfo` if `expo-network` lacks events) | Offline detection on the play screen | FR-107 |
| Crash reporting SDK (Sentry via `@sentry/react-native`, if Q17 agrees) | Crash and error reports with an Expo config plugin | FR-108 |
| Analytics SDK (chosen under Q17) | Funnel events without personal data | FR-109 |

Nothing else is added without a plan line. `expo-secure-store`, `expo-updates`, `expo-application` and
`expo-network` are installed with `npx expo install`.

## 2. What exists today (verified in the repository, 20 Dec 2026)

- Menus: splash, onboarding, dashboard, Free Play, Contests (disabled), Rankings (test data), bottom bar, real
  logo, three fonts, design tokens, copy guard.
- Play: landscape lock, keep-awake, WebView with allowlist and injected shim, load timeout, back confirmation,
  Stage 1 gamepad by default, Stage 2 overlay with haptics and multi-touch, frame-mode session flow, screenshot
  schedule and upload with retry, score reader, session log and recovery log.
- Data: shared catalogue store with device cache, thumbnails with disk cache, top scores.
- Auth: sign-in screen and provider, idle. Sign-up human check in a WebView with a system-browser fallback.
- Build: `eas.json` with `development` and `preview` (internal APK, environment `preview`), EAS project
  `@arcadechamps/arcade-champs-app`, a finished Android preview build shared with the team.
- Quality: typecheck, lint and 150+ unit tests, coverage thresholds in `package.json`.
- Identifiers: `com.arcadechamps.phase1test` for both stores. This must change before the first store upload
  (FR-401, Q18).
- Missing for launch: production profile, store credentials, `expo-updates`, secure auth storage, sign-up and
  reset flows, account deletion, profile screen, privacy and terms pages, crash and analytics, store listing,
  iOS build, device matrix results.

## 3. Architecture

```
┌────────────────────────── Phone ──────────────────────────┐
│ Expo app                                                  │
│  src/app/*  screens: splash, onboarding, dashboard,       │
│             free play, play, profile, auth, contests      │
│  ├─ auth/      provider · secure session storage          │
│  ├─ lib/       env · supabase · catalogue store           │
│  ├─ session/   create row · schedule · upload · score     │
│  ├─ bridge/    zod schemas · shim · command builders      │
│  ├─ controls/  layouts · overlay (Stage 2)                │
│  ├─ metrics/   summary maths · SessionLog · export        │
│  └─ release/   version check · update check · reporting   │
│            ▲ postMessage / injectJavaScript ▼             │
│  WebView ── shim (injected before load)                   │
│    mode frame : /game-frame.html?rom=...&core=...         │
│    mode hosted: /m/play/:slug?contest=...   (Hamza, D3)   │
└───────────────┬───────────────────────────────────────────┘
                │ HTTPS
   www.arcadechamps.com (Vercel) · Supabase · score reader
```

The play architecture (frame and hosted modes, bridge contract v1, shim, session flow, `SessionLog` v1) is
unchanged from Phase 1 and is kept as built. The source of truth for it is the code in `src/bridge`,
`src/session` and `src/metrics`, with the decisions below. Any change to the bridge contract bumps its version
(`v` in the envelope) and updates `bridge/fixtures`.

### 3.1 Play modes (ADR-003)

| | Frame mode | Hosted mode |
|---|---|---|
| Page loaded | `/game-frame.html` (exists) | `/m/play/:slug` (new, Hamza D3) |
| Session row, screenshots, score reader | App | Page |
| Anti-cheat engine | Not present | Page, unchanged |
| Use | Practice (R1) | Contests (R2) |

R1 ships `frame` only. Frame mode is not a scored-play path. Hosted mode arrives with D3 and is what makes R2
possible; until then FR-040 to FR-044 cannot be fully verified.

### 3.2 Environments and configuration

Three environments, each an EAS environment with its own `EXPO_PUBLIC_*` values (FR-413):

| Environment | Build profile | Purpose | Supabase | Test values |
|---|---|---|---|---|
| `development` | `development` | Dev client for engineers | Development project if one exists, else production read-only use | allowed |
| `preview` | `preview` | Team testing APK or internal iOS build | As today (publishable values) | allowed |
| `production` | `production` | Store builds | Production project | none |

`src/lib/env.ts` must refuse `EXPO_PUBLIC_TEST_GAME_SLUGS` and `EXPO_PUBLIC_TEST_CONTEST_ID` when the build is a
production build (detected from `process.env.EXPO_PUBLIC_APP_ENV`, set per environment). A unit test, written
first, covers this (FR-003, FR-413). `.env.example` gains `EXPO_PUBLIC_APP_ENV`.

Every value is publishable. No service-role key, signing key or store credential is ever committed or placed in
an `EXPO_PUBLIC_*` variable (constitution Art. VII).

### 3.3 Accounts (FR-106 and FR-113 to FR-117)

- Reuse the existing `AuthProvider` and Supabase client. Add sign-up, password reset and delete-account calls.
- Sign-up uses the website's human check in the WebView (FR-060) because the backend expects it. If Hamza adds
  a native-friendly check, this plan changes by ADR.
- Session storage: a chunked `SecureStore` adapter replaces AsyncStorage for the auth session only (ADR-005 is
  closed by this). The adapter splits values into chunks under the platform limit, with a migration that reads
  an old AsyncStorage session once, moves it, and deletes it. Pure chunking logic is unit-tested first.
- Delete account: a signed-in call to a backend function (Q14, D10), then sign-out and clear of local data.
  Confirmation dialog states what is deleted. Until D10 exists, the Profile button is not shown in store builds.
- Profile screen `src/app/profile.tsx`: display name, sign-out, delete account, version, Terms, Privacy Policy,
  "Share diagnostic log" (FR-054).
- No third-party social sign-in in R1, so Apple's extra sign-in rule does not apply (FR-116).

### 3.4 Store readiness (FR-401 to FR-416)

Data inventory (FR-404) is a table kept in `docs/store-listing.md`: each data item, why, where stored, shared
with whom, retention, how to delete. It drives the Google Data safety form and the Apple privacy answers, and
must match the privacy policy. It is written before the first store build and re-checked on every release.

Permissions (FR-408): the manifest must list only what is used. Review after each dependency change with the
generated manifest from a production build. The iOS `ITSAppUsesNonExemptEncryption` flag is already `false`;
confirm it still holds when crash and analytics SDKs are added.

Listing assets (FR-406) live in `store/` (not `src/`), with a text file per locale for copy and the required
image sizes checked in `docs/store-listing.md`. Large binaries are kept in the repository only if small; else a
shared drive link is recorded.

Reviewer access (FR-407): the app needs no account for free play, so reviewers can reach every R1 feature
without one. Account features use a reviewer account created by Hamza (D2), entered only in the store consoles.

### 3.5 Release pipeline

#### Versioning
- `version` (user-visible) is set by hand in `app.json` for each release, semver `MAJOR.MINOR.PATCH`.
- `eas.json` gets `cli.appVersionSource: "remote"` and `autoIncrement: true` on the `production` profile, so
  EAS owns `android.versionCode` and `ios.buildNumber` and every upload is new. Changing `appVersionSource`
  from `local` today needs `eas build:version:set` to seed the current values once. Documented in
  `distribution.md`.
- `autoIncrement` is not used with `runtimeVersion.policy = "nativeVersion"`; the plan uses `appVersion`.

#### Build profiles (`eas.json`)
```json
{
  "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal", "android": { "buildType": "apk" } },
    "preview":     { "environment": "preview", "distribution": "internal", "channel": "preview", "android": { "buildType": "apk" } },
    "production":  { "environment": "production", "channel": "production", "autoIncrement": true }
  },
  "submit": {
    "production": {
      "android": { "track": "internal", "releaseStatus": "draft" },
      "ios": { "ascAppId": "<from App Store Connect>" }
    }
  }
}
```
The JSON is a target shape, not applied yet. Field names (`track`, `releaseStatus`, `ascAppId`, `channel`) are
read from the Expo eas.json reference at implementation time and checked with `npx eas-cli build:configure` and
a dry validation.

Production Android builds are AABs (the default); only `buildType: "apk"` makes an APK, and an APK cannot be
submitted. Production iOS builds are archives for App Store Connect.

#### Credentials
- Android: Google Play service account key uploaded to EAS (Credentials, Android, Service credentials) for EAS
  Submit; EAS holds the upload keystore. Play App Signing is on in Play Console (new apps use it by default).
- iOS: App Store Connect API key (team key, created by the Account Holder or an Admin) generated through
  `eas credentials`; EAS manages the distribution certificate and provisioning profile.
- Non-interactive CI runs need these assigned beforehand, otherwise `--non-interactive` submit fails.
- No credential file is ever committed; password manager holds recovery copies (constitution Art. VII.3).

#### Submit path
1. `npx eas-cli build --platform all --profile production` (gates run first, section 7).
2. `npx eas-cli submit --platform android --profile production` creates a release on the Play **internal**
   track (draft). The Play app is created in Play Console first (D9). The first production upload may need to
   be done through Play Console by hand if Play requires it for a brand-new app; the Expo docs offer EAS Submit
   as the default path, and the manual route is documented at `expo.fyi` if needed.
3. `npx eas-cli submit --platform ios --profile production` uploads to App Store Connect and TestFlight
   (processing takes about 10 to 15 minutes). EAS can create the App Store Connect record on first submit.
4. Promote on the stores: internal, closed testing, production with a staged rollout (Google), phased release
   (Apple). Metadata, screenshots and review notes are completed in the consoles.
5. Tag `v<version>` in git, record the two EAS build ids and the store release ids in `docs/releases.md`
   (FR-415).

#### Over-the-air updates (FR-411, pending Q22)
- `expo-updates` installed with `npx expo install`, configured with `eas update:configure`.
- `runtimeVersion` policy `appVersion`: an OTA update reaches only builds with the same app version, so native
  changes always need a new version and a store build.
- Channels `preview` and `production` map to the matching build profiles.
- Allowed over the air: JavaScript, styles, images. Not allowed: native code, new native dependencies,
  permission changes, SDK upgrades.
- Rollback: republish the last stable update. Percentage rollouts used for risky changes.
- Updates must still follow store policy; no feature that changes the app's purpose or adds a gated feature is
  shipped over the air.

#### Minimum version (FR-412)
A tiny public endpoint or table row (Hamza) returns `{ minVersion, storeUrl }`. The app checks on launch and
shows a blocking update screen when its version is lower. The check fails open (no network never blocks play).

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

### 3.8 Observability (FR-108, FR-109)
- Crash and error reporting initialised at app start, tagged with app version, build number, device model, OS.
  Source maps uploaded from the EAS build. Breadcrumbs exclude URLs with tokens and any user text.
- Analytics events: `app_open`, `game_opened`, `session_started`, `session_completed`, `session_abandoned`,
  `sign_up_started`, `sign_up_completed`. Properties: game slug, platform, app version. No email, name, token
  or device identifier beyond what the tool needs and the privacy policy states.
- A small wrapper `src/release/reporting.ts` isolates the tool so it can be swapped or switched off, and tests
  prove no personal field reaches it.

### 3.9 Contests and money (R2 and R3, not built in R1)
Planned only after the open questions are answered. The shape, for planning purposes only:
- R2: hosted mode with D3, contest list and entry from website data, rankings with live data, anti-cheat verdict
  shown. Needs Q5, Q13, Q16, D1, D3, D4.
- R3: wallet and payments use the stores' rules and a regulated payment route chosen with legal. Needs Q15.
  Nothing in R1 imports wallet or payment code; a lint rule or a dependency check in CI keeps it that way.

## 4. Project structure

```
arcade-champs-app/
  docs/            constitution.md · spec.md · plan.md · tasks.md · distribution.md
                   releases.md · store-listing.md (to create) · design/
  store/           listing copy and graphics for both stores (to create)
  src/
    app/           Expo Router screens (splash, onboarding, dashboard, free-play, play, contests,
                   rankings, login, signup-check, profile (new))
    auth/          AuthProvider · secureStorage (new)
    bridge/        messages · shim · commands · url · allowlist · sessionInjection
    controls/      layouts · keymap · placement · touchTracker · ControlsOverlay
    metrics/       stats · sessionLog · export · deviceInfo · saveLog
    session/       schedule · sessionApi · screenshots · scoreReader · appState · recovery
    play/          usePlaySession · useDeviceLock · SetupCard · SummaryCard
    release/       reporting · version check · update check (new)
    onboarding/    seen flag · steps
    ui/            theme · contrast · copyGuard · shared components
    lib/           env · supabase · catalog · catalogStore · games · playable · gameFilter
  assets/          icons, splash, fonts, images
  plugins/         withWindowsCmake (config plugin)
  scripts/         kill-port.js, baseline helpers
  app.json · eas.json · .env.example
```

## 5. Decisions (ADRs)

### Kept from Phase 1
- ADR-001. React Native with Expo, managed workflow. Fallbacks remain a PWA wrapper, Capacitor or native shells
  around the same hosted page.
- ADR-002. Hosted page first, bundled page deferred. Offline play stays out of scope until a measured need.
- ADR-003. Two play modes; the session is shared by injection into the page's `localStorage`, never over the bridge.
- ADR-004. Measure in the page, record in the app. Numbers describe what the page sees.
- ADR-006. Routes in `src/app/`.
- ADR-007. Stage 2 overlay sends synthetic keyboard events that the shim and the hosted page must drop after the
  session ends (FR-042).
- ADR-008. Own multi-touch tracking for the overlay.
- ADR-009. Release 1 menus use neutral copy (no prize, money or entry-fee wording). Status changes from
  proposed to accepted; it is revisited for R2 and R3 under Q15 and Q16, and the copy guard is updated with it.

### Changed
- ADR-005 (closed). Auth storage moves from AsyncStorage to a chunked SecureStore adapter (FR-106).

### New
- ADR-016. Release stages R0 to R3. Context: stores approve a simple free app faster, and money brings legal
  and policy risk. Decision: ship free play and accounts first; contests and money come as later updates of the
  same listing. Consequence: R1 code has no contest or payment path a player can reach.
- ADR-017. EAS Build and EAS Submit are the only way store binaries are made. Context: the dev machine is
  Windows and iOS cannot build locally; one pipeline keeps signing consistent. Consequence: store accounts and
  credentials are held in EAS; a local Android build stays a development tool only.
- ADR-012. Remote app version source with auto-increment. Context: stores reject reused version codes and build
  numbers. Consequence: EAS owns those two numbers; `version` in `app.json` is edited by hand per release.
- ADR-013. Runtime version policy `appVersion` for EAS Update. Consequence: OTA updates reach only the matching
  store version; native changes need a new app version.
- ADR-014. Crash and analytics behind one wrapper (`release/reporting.ts`), tool chosen under Q17.
- ADR-015. Final application identifiers are chosen once (Q18) and recorded here when answered. Until then no
  production build is submitted to a store.

## 6. Constitution check

| # | Gate | Result |
|---|---|---|
| 1 | Anti-cheat, focus, input, screenshot parity | Pass: R1 has no scored play; R2 is gated on PR-5 |
| 2 | Release stages respected, no wallet or contest code reachable in R1 | Pass by ADR-016 and FR-074 |
| 3 | Quality bars have method, tool, sample and aggregation | Pass (spec section 7) |
| 4 | Emulator and anti-cheat owned by the web page | Pass |
| 5 | Tests first for pure logic, device checks listed | Pass; each new task names its test |
| 6 | Schema-validated bridge, allowlisted navigation | Pass; unchanged |
| 7 | No secrets or personal data | Pass; store credentials live in EAS and store consoles only |
| 8 | Managed Expo, pinned, justified dependencies | Pass (section 1) |
| 9 | Requirement IDs; no open clarification on started work | Pass: blocked FRs are not planned in tasks |
| 10 | Failure leaves a readable log and a report | Pass (`SessionLog`, FR-108) |

## 7. Test strategy

| Layer | What | Tooling | Gate |
|---|---|---|---|
| Unit | bridge, controls, metrics maths, session schedule, env rules, secure-storage chunking, version compare, reporting scrub | jest + jest-expo, tests first | every commit; thresholds in `package.json` |
| Static | types, lint | `npm run typecheck`, `npx expo lint` | every commit |
| Screen | each screen's text, navigation, disabled states, copy guard | Testing Library | every commit |
| Contract | frame page messages match the schemas | fixtures from `game-frame.html`, drift check when the web repo is present | when the web page changes |
| Release | production build starts, signs in, plays a game, deletes an account, updates over the air | device matrix + `distribution.md` checklist | every store submission |
| Device | quality bars PM-1 to PM-7, interruptions FR-044, sign-up check FR-060 | device matrix (spec section 7) | R1a, R1b |

Before any build for a store: `npm run typecheck`, `npx expo lint`, `npm test`, `npx expo-doctor` and
`npx expo export --platform android` must pass.

## 8. Risks

| ID | Risk | Effect | Mitigation |
|---|---|---|---|
| R1 | Threaded cores need cross-origin isolation, inconsistent in WebViews | Some games fail or are slow | Device matrix; mark such games not playable via the web admin |
| R2 | iOS WKWebView audio needs a user gesture | Silent start | Game starts from the player's tap; PM-3 check on iPhone |
| R3 | Synthetic overlay input bypasses trusted-event checks | Fairness defect in R2 | FR-042; Stage 1 stays default |
| R4 | Touch input invisible to anti-cheat | False flags in R2 | Q5 answered before R2 |
| R5 | EmulatorJS loads from a public CDN | Load time varies, CDN outage breaks play | Record in PM-7; consider pinning or self-hosting (ADR when measured) |
| R6 | Windows machine cannot build iOS | iOS depends on EAS | ADR-017; D6 and credentials early |
| R7 | **Store rejection**: web content in a wrapper, "retro games" rights, or missing account deletion | Launch delayed | Native navigation, controls and features beyond a website; account deletion built; legal check of game rights (Legal row, spec section 11); reviewer notes |
| R8 | **Game rights**: store or rights holders object to emulated commercial games | Removal from stores | Owner's legal team confirms rights before R1b (outside this spec); games can be hidden by the web admin without an app release |
| R9 | New personal Google Play accounts may need a closed test with a minimum tester count and duration before production | Launch delayed by days or weeks | Use a company account (Q19); start the closed test early with the team |
| R10 | Wrong identifier shipped to a store | Cannot be changed | Q18 answered and recorded before the first store upload |
| R11 | Secrets or test values reach a production build | Data leak, wrong backend | FR-413 env rule with test; review of EAS environment before each build |
| R12 | Over-the-air update ships a broken change | Users stuck | Channels, staged rollout, rollback, preview channel first |
| R13 | Auth migration from AsyncStorage to SecureStore logs people out | Churn | One-time migration with test; low impact because R1 has few signed-in users |
| R14 | Metrics overhead changes behaviour | Misleading numbers | Sampling is cheap; Q12 gives a way to compare with sampling off |
| R15 | Policy changes between planning and submission | Rework | Re-read store policies at each submission (checklist item) |
| R16 | Prize or money wording reaches a store build | Rejection or legal issue | Copy guard test; Q15 before any R3 text |
| R17 | EAS or store credentials owned by one person | Bus factor | FR-402, NFR-013, two Admins on each account |

## 9. Configuration (`.env.example` target)

```
EXPO_PUBLIC_APP_ENV=preview            # development | preview | production
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_PLAY_BASE_URL=https://www.arcadechamps.com
EXPO_PUBLIC_PLAY_MODE=frame            # frame | hosted
EXPO_PUBLIC_TEST_CONTEST_ID=           # never set in production
EXPO_PUBLIC_TEST_GAME_SLUGS=           # never set in production
EXPO_PUBLIC_SCORE_READER_URL=
EXPO_PUBLIC_SESSION_SECONDS=900
EXPO_PUBLIC_MIN_VERSION_URL=           # FR-412, from Hamza
```

Everything here is publishable. No service-role key, ever.

## 10. Complexity tracking

| Added complexity | Why it is needed | Simpler option rejected |
|---|---|---|
| Two play modes | Hosted route does not exist yet; R1 must not wait | Wait for the backend |
| Injected shim | Only way to measure inside the WebView and forward legacy messages | Modify the website for every probe |
| Chunked SecureStore adapter | Supabase sessions exceed the SecureStore limit; plain AsyncStorage fails store security expectations | Keep AsyncStorage |
| EAS Update | JS-only fixes without a store review | Store release for every fix |
| Reporting wrapper | Swap or switch off crash and analytics tools in one place | Call the SDK from screens |

## 11. Menu and design system (carried over, built)

The Phase 1 menu redesign is built and is kept as the visual standard. The summary below replaces the old
section 11; the screen-by-screen reasoning is in git history if needed.

- Screens and routes: splash (`index.tsx`), onboarding, dashboard, Free Play, Contests, Rankings, play.
  Navigation is plain Stack routes plus a custom bottom bar (`ui/BottomNav.tsx`); no tabs API is relied on.
- Tokens in `ui/theme.ts` from the Stitch design (`docs/design/`): dark surface, electric-blue primary,
  magenta badges, `good`/`bad`/`warn` for results. Fonts Alata, Instrument Sans, Spline Sans Mono from
  `@expo-google-fonts/*`, loaded in the root layout with the splash held until ready.
- Contrast tested in code (`ui/contrast.ts`); copy guard (`ui/copyGuard.ts`) blocks prize, money and entry-fee
  words in R1 screens.
- Catalogue (`lib/catalog.ts`, `lib/catalogStore.ts`): one shared request, device copy, 10-minute freshness,
  thumbnails through the image render endpoint cached by `expo-image`, top scores from the public leaderboard
  function.
- Sizes: menus fit 360 to 430 pt, touch targets at least 48 pt (spec minimum 44), safe areas on every screen.
- Contests and Rankings are visual only in R1 and read fixed fixtures marked TEST.
