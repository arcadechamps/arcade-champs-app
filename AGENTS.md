This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Spec-driven development (read first)

This project follows spec-driven development. Before changing code, read `docs/constitution.md`, then the
relevant part of `docs/spec.md` and `docs/plan.md`. Build and release steps are in `docs/distribution.md`. Order of work: constitution, spec, plan, tasks, code.

- Every change traces to a requirement ID (FR-, NFR-, PM-). If none fits, update the spec first.
- Do not build anything marked `[NEEDS CLARIFICATION]`; ask the owner.
- New pure logic is test-first (write the test, see it fail, then implement).
- Never commit secrets. Only publishable EXPO_PUBLIC_* values go in `.env` (ignored) and `.env.example` (placeholders).
- Treat all WebView messages as untrusted; parse with `parsePageMessage`.
- No wallet, payment or real-contest code ships until its release stage is open (spec section 3 and 4.8).
- Store builds go only through EAS Build and EAS Submit; follow `docs/distribution.md`. Never submit to a store or publish an OTA update unless the owner asks for that specific action.
- Gates before "done": `npm run typecheck`, `npx expo lint`, `npm test`.
- Update the status boxes in `docs/tasks.md` when a task is finished.
