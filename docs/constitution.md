# Arcade Champs Mobile: Constitution

Version 1.0 · Ratified 15 Dec 2026 · Owners: Danjuma (app), Hamza (backend) · Acceptance: William Pass

This document holds the rules that every spec, plan, task and line of code in this repository must obey.
If a spec or plan conflicts with an article here, the spec or plan loses. To change an article, follow
the amendment process at the end. Nothing else may override it.

Scope note: legal and store-policy questions (game rights, store review, real-money contest rules) are
deliberately parked with the legal team. This constitution does not answer them. Article II keeps
Phase 1 clear of them by construction.

---

## Article I. Fairness parity comes first

A score earned on a phone must be earned under the same rules as a score earned on the website.

1. The website's anti-cheat engine (WASM), focus rules, input rules and screenshot rules are the source
   of truth. The app consumes them. It never re-implements, weakens or bypasses them.
2. Any divergence that makes a mobile score easier to earn, or harder to verify, than a web score is a
   blocker. It is recorded as a defect, not as a "known difference".
3. Touch input that the anti-cheat engine cannot see or classify is treated as a fairness defect until
   a requirement says how it is counted (see spec FR-040 to FR-044).

## Article II. Phase 1 build the app from design to usability  

1. No wallet, top-up, withdrawal, prize or payment code ships in this repository in Phase 1, but you can implement the code UI if you need to, to get to the next phase.
2. Phase 1 sessions run free or contest. Screen have been provide We want to use this to know if we can run our anti-cheat wasm script. 
3. Phase 1 builds are never submitted to a store. Distribution is by development build, internal APK or
   an ad hoc or internal-TestFlight build to named testers.
4. Should feel native. 

NOTE: Don't write tests you don't have to for now only for what is very important 

## Article III. Measure, never assume

1. Every pass mark in the spec has a stated method, tool, sample size and aggregation rule. A verdict
   without all four is invalid.
2. Evidence is kept: raw metric exports, slow-motion video for latency, screenshots for score checks.
   A results row without linked evidence cannot be marked go.
3. Every mobile result is compared with a control: the same game on the same phone in its normal
   browser. Without the control, a result cannot say whether the WebView or the emulator is the cause.
4. The measurement code must not distort what it measures. Metric overhead is itself measured once per
   phone (metrics on versus off).

## Article IV. Reuse before rebuild

1. The hosted web page is the single owner of emulator setup, anti-cheat and screenshot logic. The app
   adds a thin native shell around it: WebView, orientation, keep-awake, controls, measurement.
2. No game logic, scoring logic or anti-cheat logic is duplicated in TypeScript here.
3. Bundling the emulator inside the app (offline mode) is not allowed until the go or no-go review
   decides it, and then only through a recorded decision (ADR).

## Article V. Test first for logic, evidence first for devices

1. Every pure module (bridge schemas, URL building, control layouts, metric maths, session schedule)
   gets its tests written first and seen failing before the implementation exists.
2. Behaviour that only a real phone can show (frame rate, latency, heat, audio, WebView quirks) is
   covered by the device test plan, not by pretending a unit test proves it.
3. A task is not done until lint, type-check and the unit suite pass, and the device-facing part of
   its acceptance criteria has either been run on a real phone or is explicitly marked "pending device".

## Article VI. The bridge is a trust boundary

1. Everything arriving from the WebView is untrusted input. Each message is parsed against a schema
   (zod) and rejected, with a log line, if it does not match.
2. The WebView may only load origins on an allowlist built from configuration. Navigation anywhere else
   opens the system browser or is blocked.
3. The app never evaluates a string that came from the page. App-to-page commands are built from fixed
   templates with escaped, typed arguments.
4. Page messages never carry tokens. The page authenticates with its own session (spec FR-012).

## Article VII. Secrets and privacy

1. No secret is committed. Only publishable values (the Supabase URL and anon key) may appear in
   `EXPO_PUBLIC_*` variables. `.env` files are ignored by git; `.env.example` holds placeholders only.
2. No service-role key, signing key, keystore or password ever appears in this repository, in docs,
   in agent instruction files, or in logs.
3. Test credentials are shared through a password manager, never through files in the repo.
4. Metric exports contain device model, OS version and battery data only. They contain no account
   email, name or token. Exports leave the phone only when a tester chooses to share them.

## Article VIII. Small, boring and pinned

1. Stay inside Expo's managed workflow with continuous native generation (no hand-edited `ios/` or
   `android/`). Native code is added only to meet a measured need, with an ADR (for example, a thermal
   state module).
2. Dependencies are installed with `npx expo install` so versions match the SDK. Each new dependency
   needs a one-line justification in the plan.
3. The SDK version, lockfile and test-phone OS and WebView versions are recorded in every results file.

## Article IX. Spec-driven development

1. No code without a requirement ID. Every source file's purpose, and every test's name, traces to an
   `FR-`, `NFR-` or `PM-` ID in `spec.md`.
2. Order of work: constitution, then spec (what and why), then plan (how), then tasks, then code.
   If code reveals the spec is wrong, fix the spec first, then the code.
3. A requirement marked `[NEEDS CLARIFICATION]` cannot be planned or built until it is answered and
   the marker is removed in the same commit as the answer.
4. Significant decisions are written as ADRs in `plan.md` with context, decision and consequences.
5. Complexity must be justified: anything beyond the simplest approach that meets a requirement goes in
   the plan's complexity table.

## Article X. Reproducible and observable

1. Anyone with the repo, the `.env`, a phone and the test plan can repeat a test session and expect
   comparable numbers.
2. Every session writes a local log (spec `SessionLog` v1) even when it fails. Silent failure is a
   defect. Errors are surfaced to the tester on screen and recorded in the log.
3. Dates and thresholds in results are never edited after review. Corrections are appended with a note.

---

## Constitution check (used as a gate)

Every plan and every pull request answers these. A "no" needs a recorded exception.

| # | Gate | Article |
|---|---|---|
| 1 | Does it keep anti-cheat, focus, input and screenshot rules identical to the web? | I |
| 2 | Does it avoid wallet, payment, real contests and store submission? | II |
| 3 | Does each pass mark have method, tool, sample and aggregation, plus a control? | III |
| 4 | Is the emulator or anti-cheat logic still owned by the web page? | IV |
| 5 | Were tests written first for new pure logic, and are device checks listed? | V |
| 6 | Are all page messages schema-validated and all navigation allowlisted? | VI |
| 7 | Is the change free of secrets and personal data? | VII |
| 8 | Is it managed Expo, with versions pinned and new dependencies justified? | VIII |
| 9 | Does every change trace to a requirement ID, with no open clarification? | IX |
| 10 | Does a failed session still leave a readable log? | X |

## Roles and decisions

| Role | Person | Decides |
|---|---|---|
| App owner | Danjuma | App code, plan, test execution, evidence |
| Backend owner | Hamza | Web routes, edge functions, test contest and accounts |
| Acceptance | William Pass | Pass marks, game and phone selection, go or no-go |

Disagreements on a pass mark or on scope are settled by William. Disagreements on how to build
something are settled by the owner of that side (app or backend), recorded as an ADR.

## Amendment process

1. Propose the change in a pull request that edits only this file and states which article changes and why.
2. App owner and acceptance both approve.
3. Bump the version and date at the top. Add a line to the changelog below.
4. Re-run the constitution check on open specs and plans.

## Changelog

- 1.0 (15 Dec 2026): first version, written before any code.
