# Arcade Champs Mobile (Phase 1: device testing)

A test build, not a store release. It answers one question: can the existing Arcade Champs games, which run in
EmulatorJS on the website, run well enough inside a phone app to hold fair, scored contests?

Built with spec-driven development. Read in this order:

1. [docs/constitution.md](docs/constitution.md): the rules everything obeys.
2. [docs/spec.md](docs/spec.md): what and why (requirements, pass marks, open questions).
3. [docs/plan.md](docs/plan.md): how (architecture, bridge contract, decisions, risks).
4. [docs/tasks.md](docs/tasks.md): the work, with status.
5. [docs/test-plan.md](docs/test-plan.md) and [docs/results.md](docs/results.md): how to measure, where to record.

## Quick start

```bash
npm install
cp .env.example .env        # then fill in the values (publishable ones only)
npm test                    # unit tests
npm run typecheck
npx expo lint
npx expo start --dev-client # needs a development build on the phone
```

Development builds (Expo Go cannot host this reliably): `npx eas-cli build --profile development --platform android`.
EAS does not read `.env`; create each public variable with `npx eas-cli env:create`.

Play modes (`EXPO_PUBLIC_PLAY_MODE`):
- `frame`: loads the website's `/game-frame.html` directly. Works today. Measures performance and score capture. No anti-cheat.
- `hosted`: loads `/m/play/:slug`, which Hamza adds (spec D3). Needed for the anti-cheat parity tests.

Without `EXPO_PUBLIC_TEST_CONTEST_ID` the app runs in practice mode: no session row, no upload.

## Layout

```
src/app/        screens (Expo Router)
src/bridge/     message schemas, shim injected into the page, URL and allowlist rules
src/controls/   key maps, layouts, placement, multi-touch tracker, overlay
src/metrics/    statistics, SessionLog, export
src/session/    schedule, screenshots, score reader, recovery, API calls
src/play/       play-screen orchestration and cards
scripts/        browser control helpers for the baseline measurements
docs/           constitution, spec, plan, tasks, test plan, results
```

## Working rules (short form)

- No code without a requirement ID (`FR-`, `NFR-`, `PM-`) from the spec.
- New pure logic: write the test first, watch it fail, then implement.
- No secrets in git. Only publishable `EXPO_PUBLIC_*` values.
- Nothing from the page is trusted until it passes `parsePageMessage`.
- Phase 1 never touches wallets or real contests.
