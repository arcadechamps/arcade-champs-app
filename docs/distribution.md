# Distributing Arcade Champs builds (EAS): testers, stores and updates

Written for: engineers and AI coding agents who must build the app with EAS, hand a build to a tester, or submit
to Google Play and the App Store. Owner: Danjuma. Version 1.0 · 20 Dec 2026. Replaces the Phase 1 install guide.

Read [AGENTS.md](../AGENTS.md) first. Use `npx eas-cli` (not bare `eas`). Before relying on an EAS detail that is
not written here, check https://docs.expo.dev/llms.txt. Requirements: [spec.md](spec.md) section 4.10.
Release plan: [plan.md](plan.md) section 3.5.

## 1. The flow in plain words

```
Your PC (code) ──eas build──▶ Expo cloud (builds the app) ──▶ Build page on expo.dev
                                                               │
        ┌──────────────────────────────────────────────────────┤
        ▼                      ▼                               ▼
 internal APK / iOS     AAB ─ eas submit ─▶ Google Play     IPA ─ eas submit ─▶ App Store Connect
 (testers, by link)     (internal → closed → production)    (TestFlight → App Review → release)
```

- **EAS Build** is a cloud computer run by Expo. It compiles the native app and returns an installable file: an
  **APK** (Android test), an **AAB** (Android store), an **IPA** (iOS).
- **Internal** distribution (profiles `development` and `preview`) shares a build by link. Android installs an
  APK directly. iPhones need the device registered with Apple.
- **Store** distribution (profile `production`) produces store files that cannot be installed directly (except an
  Android APK, which cannot be submitted). They go to the stores with **EAS Submit**.
- Environment values (`EXPO_PUBLIC_*`) are baked into a build when it is made. Changing them or any native code
  needs a **new build**. JavaScript-only fixes can ship over the air with **EAS Update** once `expo-updates` is
  installed (plan 3.5, pending Q22).
- A **development** build needs the dev server running. Never give it to testers.

## 2. Facts about this project

| Item | Value |
|---|---|
| Expo account | `arcadechamps` (role Owner, also `arcadechampss-team`) |
| EAS project | `@arcadechamps/arcade-champs-app` (`projectId` in `app.json`) |
| App name on phone | Arcade Champs |
| Android package / iOS bundle id | `com.arcadechamps.phase1test` today. **A test name; final identifiers pending Q18. Change before the first store upload; they cannot change afterwards.** |
| URL scheme | `arcadechampsapp` |
| Build profiles (`eas.json`) | `development` (dev client APK), `preview` (standalone internal APK, environment `preview`). `production` to be added (task L-21) |
| Preview environment | EAS environment `preview` holds the public `EXPO_PUBLIC_*` values. `.env` is **not** read by EAS |
| Version source | `app.json` (local) today; `remote` with auto-increment planned (ADR-012) |
| Latest internal Android build | `080210cd-34c6-4e7a-93ab-8dfc654de337`, profile `preview`, finished 30 Dec 2026. Page: https://expo.dev/accounts/arcadechamps/projects/arcade-champs-app/builds/080210cd-34c6-4e7a-93ab-8dfc654de337 |
| iOS builds | None yet. No iOS device registered, no production credentials |
| Store accounts | Not created yet (Q19, D6, D9) |
| Test contest | `EXPO_PUBLIC_TEST_CONTEST_ID` is not set. Practice mode only until D1 |

Keep this table current when something changes.

## 3. Before any build

1. Check login: `npx eas-cli whoami`. It must show `arcadechamps`. If not, ask the owner to run
   `npx eas-cli login`. Do not log in with another person's account and do not create accounts.
2. Check the env names: `npx eas-cli env:list preview` (or `production`). Names only; never paste values into chat
   or docs. `EXPO_PUBLIC_*` values are publishable, not secrets.
3. Run the gates: `npm run typecheck`, `npx expo lint`, `npm test`, `npx expo-doctor`. Do not build if any fail.
4. Commit first if you can, so the build matches a commit and the release can be tagged.

## 4. Build

Internal Android test build (APK):

```bash
npx eas-cli build --profile preview --platform android --non-interactive
```

- The command waits for the cloud build (often tens of minutes). `--no-wait` returns at once; check with
  `npx eas-cli build:list --platform android --limit 1`. Add `--json` for machine-readable output.
- Known issue (18 Dec 2026): one build needed `EAS_NO_VCS=1` because a git metadata check failed with a
  commit-hash length error even with a valid HEAD. Use it only if that error appears, and say so in your report.

Store builds (after task L-21 and Q18 are done):

```bash
npx eas-cli build --platform android --profile production   # produces an AAB
npx eas-cli build --platform ios --profile production       # produces an iOS archive (IPA)
```

## 5. Hand a build to Android testers

1. Get the link: `npx eas-cli build:list --platform android --limit 1 --json --non-interactive`. Use
   `buildDetailsPageUrl` for the page and `applicationArchiveUrl` for the direct APK. Give testers the **build
   page** (it has a QR code).
2. The tester opens the link on the phone, taps Download, then opens the file.
3. Android asks to allow installs from the browser or file app. Allow once, then Install.
4. Open **Arcade Champs**.
5. If Android refuses to update an old install, uninstall the old copy first (same version code can repeat on
   `preview` builds until `autoIncrement` is on).

Check the link on a phone that is **not** signed in to Expo. If the page needs an Expo login, add the tester to
the Expo project first.

## 6. Hand a build to iPhone testers

Two routes:

- **TestFlight** (preferred once the Apple account exists): submit a production build with
  `npx eas-cli submit --platform ios --profile production`. Add internal testers (team members on App Store
  Connect) or external testers (needs a short Apple beta review). Testers install the TestFlight app and the build.
- **Internal ad hoc** (early testing): register the phone with `npx eas-cli device:create`, open the link in
  Safari on the iPhone and install the profile. Build again after every new device, with
  `--refresh-ad-hoc-provisioning-profile` if the profile is stale. Open the build page in Safari and tap Install.
  If iOS refuses to open the app, trust the profile in Settings > General > VPN & Device Management.

Both need a paid Apple Developer membership on the account EAS uses.

## 7. Submit to the stores

### One-time setup
1. **Google Play**: create the Play Console developer account (company), then **Create app** with the final
   package name. Create a Google service account with Play Console API access, and upload its key to EAS
   (expo.dev > project > Credentials > Android > Service credentials, or `npx eas-cli credentials --platform
   android`). New personal developer accounts may have extra closed-testing requirements before production; check
   Play Console (risk R9).
2. **Apple**: enrol the company in the Apple Developer Program. Create an App Store Connect **API key** with
   `npx eas-cli credentials --platform ios` (a team key needs an Account Holder or Admin). `eas submit` can create
   the App Store Connect app record on first use; note its **Apple ID** (`ascAppId`) into `eas.json` under
   `submit.production.ios`.
3. Non-interactive runs (CI) need these credentials assigned beforehand, or submit fails.

### Each release
1. Set `version` in `app.json` (semver). Version code and build number are handled by EAS auto-increment.
2. Gates pass (section 3) and the release checklist below is complete.
3. Build both platforms with `--profile production`.
4. `npx eas-cli submit --platform android --profile production` (Play internal track, draft) and
   `npx eas-cli submit --platform ios --profile production` (App Store Connect, TestFlight after processing,
   usually 10 to 15 minutes).
5. In Play Console: promote internal, then closed testing, then production with a staged rollout. In App Store
   Connect: complete metadata and screenshots, pick the build, submit for review, release manually.
6. Tag `v<version>` in git, add a row to [releases.md](releases.md) with build ids and store release ids.

### Release checklist (FR-414), run for every store submission
- [ ] Gates pass: typecheck, lint, tests, `expo-doctor`, Android export.
- [ ] The `production` EAS environment has no test values; `EXPO_PUBLIC_APP_ENV=production`.
- [ ] No secret in the repository (`git grep` for keys) and none in the build logs.
- [ ] Final identifiers match the store records (Q18).
- [ ] Privacy policy and terms URLs work; data inventory matches the store disclosure forms.
- [ ] Permissions reviewed (FR-408); content rating answers current.
- [ ] Reviewer notes and reviewer account are in the store consoles.
- [ ] Quality bars measured on the device matrix for this build (spec section 7).
- [ ] Account deletion works from the profile; sign-up works; free play works without an account.
- [ ] Crash reporting receives a test event from this build (FR-108).
- [ ] Store listing copy, screenshots and icons current.
- [ ] Current store policies re-read for anything that changed since the last release.

## 8. Over-the-air updates (after Q22)

- Publish: `npx eas-cli update --channel production --message "<what changed>"`. Users get it at their next launch.
- Allowed: JavaScript, styles, images. Not allowed: native code or native dependencies, permission changes, SDK
  upgrades. Those need a new store build and a new `version`.
- Test on the `preview` channel first. Roll back by republishing the last good update. Use a percentage rollout
  for risky changes.
- An update must follow store rules; never use it to add a gated feature or change the app's purpose.

## 9. Troubleshooting

| Symptom | What to do |
|---|---|
| `Nonexistent flag` on an `eas-cli` command | The CLI changed. Run `npx eas-cli <command> --help` and use the flags it shows |
| Build fails | Open the build's Logs link from `build:list`, fix the cause, rebuild. Never send the link as "ready" |
| Git commit hash length error | See the `EAS_NO_VCS=1` note in section 4 |
| App opens to a configuration error screen | `EXPO_PUBLIC_*` values missing or wrong in the build's environment. Check `env:list`, fix, and make a new build |
| Phone blocks the APK | Allow installs for that source. It is an internal test build |
| Old version still runs | Uninstall first (section 5, step 5) |
| Store rejects an upload as a duplicate version | Version code or build number was reused; check `autoIncrement` and `appVersionSource` |
| `eas submit --non-interactive` asks for credentials | Assign the service account or App Store Connect key to the project first (section 7) |

## 10. Limits for agents

- Do not change the production Supabase project (`hhlyzibngwblcwbnwaum`) and do not run `supabase db reset` from
  this repo. Those are blocked.
- Do not edit `android/` or `ios/` by hand. They are generated.
- Do not commit `.env` or any secret, key file or keystore. `.env.example` holds placeholders only.
- Do not submit to a store, publish an OTA update, or change store listings unless the owner has asked for that
  specific action. Submitting and publishing are outward-facing and hard to reverse.
- Do not treat a build as shared until the command reports FINISHED and you have the link.
- This guide covers building and distributing. Feature work follows the spec-driven order in `docs/`
  (constitution, spec, plan, tasks, code).
