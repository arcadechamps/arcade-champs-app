# Installing the Arcade Champs test build (EAS) — guide for AI agents

Written for: AI coding agents that need to build the app with EAS, or hand a test build to a tester, and may not know how EAS and phone installs fit together. Owner: Danjuma. Facts as of 18 Dec 2026.

Read [AGENTS.md](../AGENTS.md) first. Use `npx eas-cli` (not bare `eas`). Check current Expo docs with https://docs.expo.dev/llms.txt before relying on any EAS detail not written here.

## 1. The flow in plain words

```
Your PC (code)  ──eas build──▶  Expo cloud (builds the app)  ──▶  Build page on expo.dev
                                                                    │  (APK file + QR code)
Tester's phone  ◀──────────── opens link, downloads APK ◀──────────┘
     └─ Android installs it like any app (no Play Store)
```

- **EAS Build** is a cloud computer run by Expo. It takes the project from the upload, compiles the native app, and produces an installable file: an **APK** on Android, an **IPA** on iOS.
- The finished file is stored on expo.dev. The build page shows a download link and a QR code.
- A tester never needs Android Studio, Xcode or this computer. They open the link on the phone and install.
- Distribution is `internal`: the app is shared by link, never through the Play Store or App Store.
- A **preview** build (used here) is standalone. All JavaScript is inside the file, so no dev server (`expo start`) is needed.
- A **development** build (`developmentClient: true`) needs the dev server running. Do not give it to testers.
- Environment values (`EXPO_PUBLIC_*`) are baked into the build when it is made. Changing them, or any code, needs a **new build**. `expo-updates` is not installed, so there is no over-the-air update path.

## 2. Facts about this project

| Item | Value |
|---|---|
| Expo account | `arcadechamps` (role Owner, also `arcadechampss-team`) |
| EAS project | `@arcadechamps/arcade-champs-app` (`projectId` in `app.json`) |
| App name on phone | Arcade Champs |
| Android package / iOS bundle id | `com.arcadechamps.phase1test` |
| URL scheme | `arcadechampsapp` |
| Build profiles (`eas.json`) | `development` (dev client, APK), `preview` (standalone, internal, environment `preview`, APK) |
| Preview env | EAS environment `preview` holds the five public `EXPO_PUBLIC_*` values. `.env` is **not** read by EAS |
| Latest Android build | `e33887a0-cf83-4298-803e-9866b300d926`, profile `preview`, FINISHED, started 18 Dec 2026 13:39, finished 17:00 |
| Build page | https://expo.dev/accounts/arcadechamps/projects/arcade-champs-app/builds/e33887a0-cf83-4298-803e-9866b300d926 |
| iOS builds | None yet. No iOS device is registered |
| Test contest | `EXPO_PUBLIC_TEST_CONTEST_ID` is not set in the preview environment. Only practice mode works until Hamza supplies it (T-38, decision D1) |

## 3. Before you build

1. Check login: `npx eas-cli whoami`. It must show `arcadechamps`.
   - If not logged in, ask the owner to run `npx eas-cli login`. Do not log in with another person's account, and do not create accounts.
2. Check the env names: `npx eas-cli env:list preview`. Names only; do not paste values into chat or docs. `EXPO_PUBLIC_*` values are publishable, not secrets.
3. Run the gates: `npm run typecheck`, `npx expo lint`, `npm test`. Do not build if any fail.
4. Commit the change first if you can. The current `app.json` and `eas.json` edits are not committed.

## 4. Build

Android (test build for phones):

```bash
npx eas-cli build --profile preview --platform android --non-interactive
```

- The command waits for the cloud build (usually tens of minutes). Add `--no-wait` to return at once, then check with `npx eas-cli build:list --platform android --limit 1`.
- Machine-readable result: add `--json`.
- Known issue: the last build needed the environment variable `EAS_NO_VCS=1` (set it on the command line) because a git metadata check failed with a commit-hash length error. The cause was not found; a valid HEAD existed. Use it only if that error appears, and say in your report that you did.

iOS (after the steps in section 6): `npx eas-cli build --profile preview --platform ios --non-interactive`

## 5. Install on Android

1. Get the link: `npx eas-cli build:list --platform android --limit 1 --json --non-interactive`. Use `buildDetailsPageUrl` for the page and `applicationArchiveUrl` for the direct APK. Give testers the **build page** (it has a QR code).
2. The tester opens the link on the Android phone, taps Download, then opens the file.
3. Android asks to allow installs from the browser or file app. The tester allows it once and taps Install.
4. Open **Arcade Champs**.
5. If Android refuses to update an old install, uninstall the old copy first. The build does not raise the version code (no auto-increment is set), so the same version can repeat.

Check the link on a phone that is **not** signed in to Expo. Whether the page needs an Expo login was not verified; if it does, the tester must be added to the Expo project first.

## 6. Install on iPhone (not done yet)

iOS needs more setup than Android. An iPhone can only run a test build if it is **registered** with Apple for internal distribution, which needs a paid Apple Developer membership on the account EAS uses.

1. Register the phone: `npx eas-cli device:create`. It gives a link. Open the link **in Safari on the iPhone**, then follow the steps to install the profile.
2. Build again after any new phone is registered. The build must list every registered device. Use `--refresh-ad-hoc-provisioning-profile` if the profile is stale.
3. On the iPhone, open the build page link in Safari and tap Install.
4. If iOS refuses to open the app, go to Settings > General > VPN & Device Management and trust the developer profile.

Owner decisions still needed: which iPhone testers are involved, and who holds the Apple membership.

## 7. Troubleshooting

| Symptom | What to do |
|---|---|
| `Nonexistent flag` on an `eas-cli` command | The CLI version changed. Run `npx eas-cli <command> --help` and use the flags it shows |
| Build fails | Open the build's Logs link from `build:list`, fix the cause, rebuild. Do not send the link as "ready" |
| Git commit hash length error | See the `EAS_NO_VCS=1` note in section 4 |
| App opens to a configuration error screen | The `EXPO_PUBLIC_*` values are missing or wrong in the preview environment. Check `env:list preview`, fix it, and make a new build |
| Phone blocks the APK | Allow the install for that source. It is an internal test build, not from the Play Store |
| Old version still runs | Uninstall first (section 5, step 5) |

## 8. Limits for agents

- Do not change the production Supabase project (`hhlyzibngwblcwbnwaum`), and do not run `supabase db reset`. Those are blocked from this repo.
- Do not edit `android/` or `ios/` by hand. They are generated.
- Do not commit `.env` or any secret. `.env.example` holds placeholders only.
- Do not treat a build as shared until the command reports FINISHED and you have the link.
- This guide covers installing builds only. Feature work follows the spec-driven order in `docs/` (constitution, spec, plan, tasks, code).
