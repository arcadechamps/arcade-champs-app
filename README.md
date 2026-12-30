# Arcade Champs Mobile: retro arcade games on Android and iOS

The official mobile app for [Arcade Champs](https://www.arcadechamps.com), a platform for retro arcade games
played in the browser with EmulatorJS and scored in fair, skill-based contests. This repository is the
**Expo / React Native** app that brings those games to phones.

> **Status: moving from internal testing to store launch.** The games run on real phones and an internal
> Android build is with the team. The goal now is a public release on Google Play and the App Store, then
> scored contests. See [docs/spec.md](docs/spec.md) for the release stages.

Browsing games and practising needs no account. Signing in is only needed to enter a contest.

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Getting started: clone, install, configure](#getting-started-clone-install-configure)
- [Run on a virtual device (Android emulator)](#run-on-a-virtual-device-android-emulator)
- [Run on a real device](#run-on-a-real-device)
- [Scripts](#scripts)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [Testing and quality gates](#testing-and-quality-gates)
- [Troubleshooting](#troubleshooting)
- [Documentation (spec-driven development)](#documentation-spec-driven-development)
- [Useful links](#useful-links)
- [Contributing and rules](#contributing-and-rules)
- [License](#license)

## Features

- Retro arcade games from the Arcade Champs catalogue, loaded from Supabase
- Play modes: `frame` (loads the website's game frame directly) and `hosted` (planned)
- Touch controls overlay with multi-touch tracking and layout placement
- Practice mode with no account and no uploads
- Session timing, screenshots, score capture and exportable session logs for diagnostics
- Android and iOS; store builds are made in the cloud with EAS (see [Prerequisites](#prerequisites) and [docs/distribution.md](docs/distribution.md))

## Tech stack

| Area | Technology |
|---|---|
| Framework | [Expo](https://expo.dev) SDK 58, React Native 0.88, React 19.3 |
| Routing | [Expo Router](https://docs.expo.dev/router/introduction/) (file-based routes in `src/app/`) |
| Language | TypeScript 6 (`strict: true`) |
| Game host | `react-native-webview` loading the website's EmulatorJS pages |
| Backend | [Supabase](https://supabase.com) (auth, games, sessions, screenshot upload) |
| Validation | [Zod](https://zod.dev) for every WebView message and stored log |
| Native dev | `expo-dev-client` (development builds) |
| Builds | [EAS Build](https://docs.expo.dev/build/introduction/) and [EAS Submit](https://docs.expo.dev/submit/introduction/) |
| Testing | Jest with `jest-expo`, React Native Testing Library, ESLint (`eslint-config-expo`) |

## Prerequisites

- **Node.js**: a current LTS release, with npm
- **Git**
- **Android Studio** with the Android SDK and an Android Virtual Device (AVD), for the emulator
- **A physical Android phone** with developer options and USB debugging enabled (optional)
- **Windows users:** enable long paths so the native build does not hit the 260-character limit. Set
  `LongPathsEnabled` to `1` under `HKLM\SYSTEM\CurrentControlSet\Control\FileSystem`. The project's config
  plugin pins CMake 3.31.6 for this.
- **iOS:** cannot be built on Windows. Use EAS cloud builds (`eas build`) or a Mac with Xcode.

## Getting started: clone, install, configure

```bash
# 1. Clone the repository
git clone https://github.com/arcadechamps/arcade-champs-app.git
cd arcade-champs-app

# 2. Install dependencies (always install Expo packages with `npx expo install`)
npm install

# 3. Create your local environment file and fill in publishable values only
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env

# 4. Check that everything works before running the app
npm run typecheck
npx expo lint
npm test
```

Then start the development server (the app needs a **development build** on the device, not Expo Go):

```bash
npx expo start --dev-client
```

Press `a` to open Android, or scan the QR code with the development build.

## Run on a virtual device (Android emulator)

1. **Install Android Studio**, then open *Tools > Device Manager* and create two virtual phones:
   - `Lean_Phone` (a low-end phone profile)
   - `Mid_Range_Phone` (a mid-range phone profile)

   The `device:*` scripts expect these exact names. Any phone profile works.

2. **Add the emulator to your PATH** so the `emulator` command works (for example
   `%LOCALAPPDATA%\Android\Sdk\emulator`).

3. **Start an emulator** from a terminal:

   ```bash
   npm run device:lean     # or: npm run device:mid
   ```

4. **Build and install the development app** on the running emulator:

   ```bash
   npm run android         # runs: expo run:android
   ```

   The first build takes a while because it compiles the native code. Later runs are much faster.

5. **Open the app.** With the dev server running (`npx expo start --dev-client`), the app connects
   automatically. If it cannot reach the dev server, see [Troubleshooting](#troubleshooting).

## Run on a real device

### Option A: USB (fastest for development)

1. On the phone, enable **Developer options** (tap *Build number* seven times in *About phone*), then
   enable **USB debugging**.
2. Connect the phone by USB and accept the debugging prompt.
3. Confirm the phone is visible:

   ```bash
   adb devices            # your device should be listed as "device"
   ```

4. Build and install the development app on the phone:

   ```bash
   npm run android
   ```

5. Start the dev server and open the app on the phone:

   ```bash
   npx expo start --dev-client
   ```

### Option B: EAS development build (no Android Studio needed)

1. Build a development APK in the cloud (requires an Expo account and `npx eas-cli login`):

   ```bash
   npx eas-cli build --profile development --platform android
   ```

2. Open the build link on the phone, or scan its QR code, and install the APK.
3. Make sure the phone and computer are on the same Wi-Fi network, then run:

   ```bash
   npx expo start --dev-client
   ```

   Scan the QR code with the installed development app. If the network blocks local connections, add
   `--tunnel`.

Note: EAS does not read your local `.env` file. Create each public variable in EAS with
`npx eas-cli env:create`.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Start the Expo dev server |
| `npm run android` | Build and run the development app on an emulator or USB phone |
| `npm run ios` | Build and run on iOS (requires a Mac with Xcode) |
| `npm run device:lean` | Start the `Lean_Phone` emulator |
| `npm run device:mid` | Start the `Mid_Range_Phone` emulator |
| `npm test` | Run unit tests (Jest) |
| `npm run test:coverage` | Run tests with the coverage report and thresholds |
| `npm run typecheck` | TypeScript check without emitting files |
| `npm run lint` | Lint with Expo's ESLint config |
| `npm run baseline:print` | Print baseline measurement data |
| `npm run baseline:summary` | Summarise baseline measurement data |

Useful Expo commands:

```bash
npx expo install <package>    # install a dependency with SDK-compatible versions
npx expo install --fix        # fix incompatible package versions
npx expo-doctor               # diagnose dependency and config problems
```

## Environment variables

Copy `.env.example` to `.env` (git-ignored). Only **publishable** values go here. Never put a service-role
key, password or token in any `EXPO_PUBLIC_*` variable.

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable (anon) key |
| `EXPO_PUBLIC_PLAY_BASE_URL` | Website base URL, default `https://www.arcadechamps.com` |
| `EXPO_PUBLIC_PLAY_MODE` | `frame` (default, works today) or `hosted` (planned) |
| `EXPO_PUBLIC_TEST_CONTEST_ID` | Test contest for sessions (internal builds only). Empty means practice mode: no session row, no upload |
| `EXPO_PUBLIC_TEST_GAME_SLUGS` | Optional comma-separated game slugs to narrow the list (internal builds only). Empty shows every active game |
| `EXPO_PUBLIC_SCORE_READER_URL` | Score reader endpoint (frame mode) |
| `EXPO_PUBLIC_SESSION_SECONDS` | Session length in seconds, default `900` |

## Project structure

```
arcade-champs-app/
├── src/
│   ├── app/           Screens and routes (Expo Router). Every file here is a screen
│   ├── auth/          Auth provider and session state
│   ├── bridge/        WebView message schemas, injected shim, URL and allowlist rules
│   ├── controls/      Key maps, control layouts, placement, multi-touch tracker, overlay
│   ├── lib/           Environment config, Supabase client, game list, playability rules
│   ├── metrics/       Statistics, session log, export, device info
│   ├── play/          Play-screen orchestration and cards
│   ├── session/       Schedule, screenshots, score reader, recovery, API calls
│   ├── build/         Tests for the build configuration plugin
│   └── ui/            Shared UI components and theme
├── plugins/           Expo config plugins (withWindowsCmake)
├── scripts/           Developer helpers (kill-port, baseline summaries)
├── assets/            App icons, splash screen and images
├── docs/              Constitution, spec, plan, tasks, distribution guide, release log
├── app.json           Expo app configuration
├── eas.json           EAS build profiles
└── android/           Generated native project (git-ignored, do not edit by hand)
```

`ios/` and `android/` are generated by Expo (Continuous Native Generation). Configure native behaviour in
`app.json` and config plugins, not in those folders.

## Testing and quality gates

Run these before every commit or pull request:

```bash
npm run typecheck
npx expo lint
npm test
```

Coverage thresholds (enforced by `npm run test:coverage`): 90% lines, statements and functions, 80% branches.

New pure logic is test-first: write the test, watch it fail, then implement.

## Troubleshooting

- **The app on the emulator cannot reach the dev server.** Forward the Metro port over USB:

  ```bash
  adb reverse tcp:8081 tcp:8081
  ```

  Then reopen the app. If the phone is on another network, use `npx expo start --dev-client --tunnel`.

- **`npm run android` fails with a path or CMake error on Windows.** Enable long paths (see
  [Prerequisites](#prerequisites)), then delete the `android/` folder and rebuild. It is regenerated.

- **Expo Go shows an error about native modules.** Expo Go includes only its own native modules. Use a
  development build instead (see [Run on a real device](#run-on-a-real-device)).

- **The game WebView is blank or crashes on an emulator.** Try the other emulator (`npm run device:mid`) and
  check the AVD graphics setting. Record the device and emulator in the test results.

- **`emulator` is not recognised.** Add the Android SDK `emulator` folder to your PATH and restart the terminal.

- **Dependency version errors after an upgrade.** Run `npx expo install --fix` and `npx expo-doctor`.

## Documentation (spec-driven development)

This project follows spec-driven development. Read these in order before changing code:

1. [docs/constitution.md](docs/constitution.md): the rules everything obeys
2. [docs/spec.md](docs/spec.md): what and why (release stages, requirements, quality bars, open questions)
3. [docs/plan.md](docs/plan.md): how (architecture, bridge contract, decisions, risks)
4. [docs/tasks.md](docs/tasks.md): the work, with status
5. [docs/distribution.md](docs/distribution.md): build, share with testers, submit to the stores, update over the air
6. [docs/releases.md](docs/releases.md): the record of every build and release

Every change traces to a requirement ID (`FR-`, `NFR-` or `PM-`) in the spec.

## Useful links

- **Arcade Champs website:** [www.arcadechamps.com](https://www.arcadechamps.com)
- **Expo documentation:** [docs.expo.dev](https://docs.expo.dev)
- **Expo Router:** [docs.expo.dev/router/introduction](https://docs.expo.dev/router/introduction/)
- **Development builds:** [docs.expo.dev/develop/development-builds/introduction](https://docs.expo.dev/develop/development-builds/introduction/)
- **EAS Build:** [docs.expo.dev/build/introduction](https://docs.expo.dev/build/introduction/)
- **EAS Submit:** [docs.expo.dev/submit/introduction](https://docs.expo.dev/submit/introduction/)
- **React Native:** [reactnative.dev](https://reactnative.dev)
- **Supabase:** [supabase.com/docs](https://supabase.com/docs)
- **Android Studio emulator:** [developer.android.com/studio/run/emulator](https://developer.android.com/studio/run/emulator)
- **Enable USB debugging:** [developer.android.com/studio/debug/dev-options](https://developer.android.com/studio/debug/dev-options)

## Contributing and rules

- No code without a requirement ID from the spec.
- No secrets in git. Only publishable `EXPO_PUBLIC_*` values.
- Treat every WebView message as untrusted. Parse it with `parsePageMessage`.
- No wallet, payment or real-contest code until its release stage is open (spec section 3).
- Build and submit to the stores only with EAS, following [docs/distribution.md](docs/distribution.md).
- Update the status boxes in `docs/tasks.md` when a task is finished.

## License

See [LICENSE](LICENSE).
