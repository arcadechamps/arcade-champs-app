# Arcade Champs Mobile: Constitution

Version 2.0 · Ratified 15 Dec 2026, amended 20 Dec 2026 · Owners: Danjuma (app), Hamza (backend) · Acceptance: William Pass

This document holds the rules that every spec, plan, task and line of code in this repository must obey.
If a spec or plan conflicts with an article here, the spec or plan loses. To change an article, follow
the amendment process at the end. Nothing else may override it.

Scope note: the constitution governs how we build. Legal questions (game rights, real-money rules, store
gambling policy) are decided by the owner and legal team and tracked in the spec as clarifications
(Q15, Q16). Article II keeps the code clear of them until they are answered.

---

## Article I. Fairness parity comes first

A score earned on a phone must be earned under the same rules as a score earned on the website.

1. The website's anti-cheat engine (WASM), focus rules, input rules and screenshot rules are the source
   of truth. The app consumes them. It never re-implements, weakens or bypasses them.
2. Any divergence that makes a mobile score easier to earn, or harder to verify, than a web score is a
   blocker. It is recorded as a defect, not as a "known difference".
3. Touch input that the anti-cheat engine cannot see or classify is treated as a fairness defect until
   a requirement says how it is counted (spec FR-040 to FR-044).

## Article II. Release in stages, money last

1. The product ships in stages (spec section 3): internal, closed beta, public free release, scored
   contests, then money. Each stage has an exit gate. Work for a later stage is not reachable by a player
   in an earlier stage's build.
2. No wallet, top-up, withdrawal, prize or payment code ships in a build until its stage is open and
   spec section 4.8 is unblocked. Disabled placeholders use neutral copy (spec FR-074).
3. Store submission is allowed for stages R1 and later, only through the pipeline in `docs/distribution.md`
   and only when the owner has asked for that submission.
4. The app should feel native: native navigation, haptics, safe areas, system share, system back.
5. Do not write tests that add no protection. Write them for logic that matters and for every requirement
   marked test-first (Article V).

## Article III. Quality is measured, never assumed

1. Every launch quality bar in the spec has a stated method, tool, sample and aggregation. A verdict
   without all four is invalid.
2. Evidence is kept with the release: the measured numbers, the device list and the build id, in
   `docs/releases.md`. A bar without a recorded measurement cannot be marked as met.
3. When a result is surprising, compare it with a control: the same game on the same phone in its normal
   browser. This separates WebView cost from emulator cost.
4. The measurement code must not distort what it measures; overhead is checked when sampling can be
   switched off (spec FR-056).

## Article IV. Reuse before rebuild

1. The hosted web page is the single owner of emulator setup, anti-cheat and screenshot logic. The app adds
   a thin native shell around it: WebView, orientation, keep-awake, controls, accounts, release plumbing.
2. No game logic, scoring logic or anti-cheat logic is duplicated in TypeScript here.
3. Bundling the emulator inside the app (offline mode) is not allowed until a recorded decision (ADR) says so.

## Article V. Test first for logic, evidence first for devices

1. Every pure module (bridge schemas, URL building, control layouts, metric maths, session schedule,
   environment rules, storage chunking, version comparison) gets its tests written first and seen failing
   before the implementation exists.
2. Behaviour that only a real phone can show (frame rate, latency, heat, audio, WebView quirks, store
   install) is covered by the device checks in the spec, not by pretending a unit test proves it.
3. A task is not done until lint, type-check and the unit suite pass, and the device-facing part of its
   acceptance criteria has either been run on a real phone or is explicitly marked "pending device".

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
2. No service-role key, signing key, keystore, store API key, service-account file or password ever appears
   in this repository, in docs, in agent instruction files, or in logs. Store and signing credentials live
   in EAS and in the store consoles.
3. Test and reviewer credentials are shared through a password manager or the store consoles, never through
   files in the repo.
4. Diagnostic logs, crash reports and analytics contain device model, OS version, app version and battery data
   only. They contain no account email, name or token. Logs leave the phone only when the player chooses to
   share them.
5. What the app collects is written down in the data inventory (`docs/store-listing.md`), matches the privacy
   policy, and is the source for the store data disclosures. A new data item is added there in the same commit
   that collects it.
6. The app offers account deletion wherever it offers account creation.

## Article VIII. Small, boring and pinned

1. Stay inside Expo's managed workflow with continuous native generation (no hand-edited `ios/` or
   `android/`). Native code is added only to meet a measured need, with an ADR.
2. Dependencies are installed with `npx expo install` so versions match the SDK. Each new dependency
   needs a one-line justification in the plan.
3. The SDK version, lockfile and tested device and OS versions are recorded in every release's notes.
4. Store binaries are built only by EAS Build and uploaded only by EAS Submit (ADR-011), so signing stays
   consistent and any permitted teammate can repeat a release.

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

## Article X. Reproducible, observable, reversible

1. Anyone with the repo, the EAS access, a phone and the distribution guide can repeat a build and a test
   session and expect comparable results.
2. Every play session writes a local log (spec `SessionLog` v1) even when it fails, and production builds
   report crashes (spec FR-108). Silent failure is a defect. Errors are shown to the player and recorded.
3. Dates and thresholds in release records are never edited after the release. Corrections are appended
   with a note.
4. A release can be rolled back: over-the-air by republishing the last good update, in the stores by halting
   the rollout and shipping a fixed build. A change that cannot be rolled back needs an ADR.

---

## Constitution check (used as a gate)

Every plan and every pull request answers these. A "no" needs a recorded exception.

| # | Gate | Article |
|---|---|---|
| 1 | Does it keep anti-cheat, focus, input and screenshot rules identical to the web? | I |
| 2 | Does it respect the release stages, with no wallet, payment or real contest reachable early? | II |
| 3 | Does each quality bar have method, tool, sample and aggregation, with evidence kept? | III |
| 4 | Is the emulator or anti-cheat logic still owned by the web page? | IV |
| 5 | Were tests written first for new pure logic, and are device checks listed? | V |
| 6 | Are all page messages schema-validated and all navigation allowlisted? | VI |
| 7 | Is the change free of secrets and personal data, and is the data inventory current? | VII |
| 8 | Is it managed Expo, with versions pinned, new dependencies justified, and stores reached only through EAS? | VIII |
| 9 | Does every change trace to a requirement ID, with no open clarification? | IX |
| 10 | Does a failed session leave a log, and can the release be rolled back? | X |

## Roles and decisions

| Role | Person | Decides |
|---|---|---|
| App owner | Danjuma | App code, plan, builds, releases, evidence |
| Backend owner | Hamza | Web routes, edge functions, accounts, test contest, deletion path |
| Acceptance | William Pass | Quality bars, release go or no-go, store listing, legal route |

Disagreements on a quality bar, store listing or scope are settled by William. Disagreements on how to build
something are settled by the owner of that side (app or backend), recorded as an ADR.

## Amendment process

1. Propose the change in a pull request that edits only this file and states which article changes and why.
2. App owner and acceptance both approve.
3. Bump the version and date at the top. Add a line to the changelog below.
4. Re-run the constitution check on open specs and plans.

## Changelog

- 1.0 (15 Dec 2026): first version, written before any code.
- 2.0 (20 Dec 2026): Phase 1 testing is complete and the project moves to development and store launch.
  Article II becomes staged releases with money last (no longer "no store"). Article III becomes launch quality
  bars with kept evidence (no mandatory control for every result). Article VII adds store credentials, a data
  inventory and account deletion. Article VIII adds EAS as the only route to the stores. Article X adds crash
  reporting and rollback. Roles updated.
