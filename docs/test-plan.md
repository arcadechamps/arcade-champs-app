# Arcade Champs Mobile: Phase 1 Test Plan

Version 0.2 · 15 Dec 2026 · Verifies [spec.md](spec.md) · Procedure for the measurements in spec section 7
Results go in [results.md](results.md). Rules come from [constitution.md](constitution.md) Article III.

Every verdict needs: method, tool, sample, aggregation, a control, and linked evidence.

---

## 1. Test layers

| Layer | Command | When | Covers |
|---|---|---|---|
| Static | `npm run typecheck` and `npx expo lint` | every commit | NFR-001 |
| Unit | `npm test` (`npm run test:coverage` for numbers) | every commit | Bridge, shim, metrics, controls, schedule, screenshots, recovery. Thresholds are enforced in `package.json` |
| Bundle | `npx expo export --platform android` | before each build | App compiles and resolves every import |
| Device functional | section 6 checklists | each new build | FR and user-story acceptance |
| Device measurement | sections 4 and 5 | test week | PM-1 to PM-7 |
| Parity | section 7 | after hosted mode exists | FR-040 to FR-044 |

Unit tests prove logic. They do not prove frame rate, latency, heat, audio or WebView behaviour. Those need
a phone (constitution Art. V.2).

## 2. Environment

### 2.1 Accounts and data
- Test accounts only, created by Hamza (D2), shared by password manager. Never write them into the repo.
- Test contest (D1): zero fee, flagged as test. Put its ID in `EXPO_PUBLIC_TEST_CONTEST_ID`.
  Without it the app runs in practice mode (no row, no upload). Practice mode is enough for PM-1 to PM-5 and PM-7.
- `.env` copied from `.env.example`. EAS builds do not see `.env`; set each public variable with
  `npx eas-cli env:create` (they are publishable values).

### 2.2 Builds
1. `npm install`, then `npx eas-cli login`, then `npx eas-cli build --profile development --platform android`.
2. Install the APK on each Android phone. Start Metro with `npx expo start --dev-client -c` for fast iteration.
3. For timing runs use a `preview` build (`--profile preview`), not the dev client, because the dev client
   adds overhead. Record which build type each run used.
4. iOS: only after D6 and Q2. Same steps with `--platform ios`.
5. Android emulator only (never a real phone): the emulator's GPU is on WebView's WebGL blocklist, so
   EmulatorJS fails with "Failed to start game" (`WebGL1 blocklisted` in logcat). Once per emulator:
   `adb shell "echo '_ --ignore-gpu-blocklist' > /data/local/tmp/webview-command-line"` and
   `adb shell am set-debug-app --persistent com.arcadechamps.phase1test`, then restart the app. In Git Bash
   set `MSYS_NO_PATHCONV=1` first. Emulator frame rates are not evidence; measure on real phones.

### 2.3 Phone matrix (fill at the start of week 1; spec section 9)
At least one low-end Android, one recent Android, one iPhone. Record per phone in `results.md`:
model, OS version, RAM, WebView version (Android: Settings, Apps, Android System WebView) or iOS version
(Safari version follows iOS), battery health if available, and the date.

### 2.4 Pre-flight checklist (before every session)
- [ ] Battery 80 percent or more, unplugged, Battery Saver off.
- [ ] Brightness 50 percent, auto-brightness off, volume 50 percent, Do Not Disturb on (except when testing interruptions).
- [ ] Same Wi-Fi network, nothing else heavy running; phone has rested 10 minutes since the last session (cool start).
- [ ] Airplane mode off, location and Bluetooth off, other apps closed.
- [ ] App build type and version noted; metrics switch set as the run requires.
- [ ] For video runs: camera on a stand at 240 fps, screen and touch point both in frame.

## 3. Sample design

Per phone, per game, per control condition:
- Three 15-minute sessions (spec section 7), run back to back with a 10-minute cool-down.
- One control session of 15 minutes in the phone's own browser (Chrome on Android, Safari on iPhone) with the
  same measurement script (section 4.1). The control is not repeated three times unless a result is disputed.
- One metrics-off session (FR-056) per phone, on the heaviest game, to measure measurement overhead (R7).

Order: randomise game order per phone so heat from one game does not always follow the same one. Record the order.

## 4. Session protocol (one 15-minute session)

1. Complete the pre-flight checklist. Note start time and battery level.
2. Open the app (no sign-in, spec Q8), choose the game. The session starts at once with Stage 1 and sampling on (FR-024, amended 18 Dec 2026). Stage 2 and the metrics-off run wait for Q12.
3. Tap Start session. Note the time of the tap. Wait for the game; it starts on its own (FR-015). If there
   is no sound (iOS may still hold audio until a touch), tap the game once and note it (PM-3).
4. Play for the full duration with a repeatable routine: continuous play, not pausing, no leaving the app.
   Every 3 minutes, do the 20-tap latency routine (section 5.2) on a menu-free moment.
5. When the timer ends, do not touch the phone until the summary appears (the end-of-session pause and final
   screenshot happen on their own).
6. On the summary: read the in-app marks, note anything flagged, tap Share log file, save it to the evidence folder.
7. Fill the session row in `results.md` the same day. Do not edit measured numbers afterwards; append notes.

### 4.1 Control session in the phone's browser (Android)
1. Enable USB debugging. In Chrome on the phone open the same frame URL the app used (visible in the session log under
   `config.baseUrl` plus the game; or open the game page directly).
2. On the PC open `chrome://inspect`, inspect the page, open the console.
3. `npx tsx scripts/print-baseline.ts`, paste its output into the console. It records the same frame and touch
   samples the app records.
4. Play the same routine for 15 minutes. At the end: `copy(JSON.stringify(window.__acLog))`, save to
   `evidence/<phone>/<game>-control.json`.
5. `npx tsx scripts/baseline-summary.ts evidence/<phone>/<game>-control.json 60`.
iPhone control needs Safari Web Inspector on a Mac. Without one, record "no control" and say so in the verdict
(Art. III.3 allows a result only with its control, so an iPhone verdict stays provisional).

## 5. Measurement methods

### 5.1 PM-1 Frame rate
- Source: the shim's animation-frame loop (FR-050): per second fps, dropped frames (gaps over 25 ms) and the longest gap.
  This is the page's animation-frame rate, which tracks the emulator loop when it keeps up. It is not photons.
- Pass: average at least 92 percent of the core's native rate, 1 percent low at least 75 percent of it,
  zero seconds with a gap over 1 s. Use the worst of the three sessions.
- Cross-check: the control session (section 4.1). If the control also fails, the cause is the emulator or the phone,
  not the WebView, and the verdict records that.
- Evidence: the three `SessionLog` files and the control summary.

### 5.2 PM-2 Touch delay
Two measures, both required:
1. In-app (FR-051): touch to the next animation-frame callback; pass p95 at most 50 ms. It is a lower bound.
2. Video, tap to photon: film at 240 fps with the finger and the screen in view. For 20 taps per session
   (a jump or fire button with an instant on-screen reaction):
   - Count frames from the frame where the fingertip contacts the glass to the first frame where the screen changes.
   - delay (ms) = frames x 1000 / 240.
   - Record the median of the 20 taps. Pass: median under 100 ms.
- Run the same routine in the control browser for the control value.
- Evidence: the video file name and a 20-row table in `results.md`.

### 5.3 PM-3 Audio
- Checklist (all must be yes): sound starts after the first tap on iOS; no crackle in 15 minutes; no drift.
- Sync test: once per session play a known sound event (for example, coin insert) while filming; the sound should land
  within about 80 ms of the visual in the 240 fps video.
- Evidence: a note per session and the clip.

### 5.4 PM-4 Heat
- Android: during the session, from a PC: `adb shell dumpsys thermalservice` once a minute. PowerShell example:
  `1..16 | % { adb shell dumpsys thermalservice | Select-String "Thermal Status|mStatus"; Start-Sleep 60 }`.
  Record the highest status. Pass: below MODERATE.
- Also note any on-screen thermal warning and whether the phone is hot to touch by minute 15.
- iPhone: needs T-42 (Q6). Until then record "not measured".

### 5.5 PM-5 Battery
- Start and end level come from the app (FR-053). Start at 80 percent or more. The percentage resolution is
  1 percent, so use three sessions and the mean. Pass: mean under 10 percent, each under 12.
- Note brightness and volume used.

### 5.6 PM-6 Score reader
1. Do not look at the reader's answer first.
2. Open the final screenshot (summary screen, or storage path in the log) and read the score yourself; write it down.
3. Compare with `score.reader` in the log. Pass: identical in every session. Any blank or flagged screenshot is a fail
   for that session and the cause is recorded.
- Run once with the same game on the website on a desktop for a sanity check of the reader itself.

### 5.7 PM-7 Load time
- 5 cold loads per game: kill the app, open it, sign in once, then Start session; use `timing.tapToReadyMs`.
- Wi-Fi only. Median of 5. Pass: under 5 s. Note the CDN cache state (first load after a long gap is slowest) and
  the ROM size.

## 6. Functional checklists (per build, per phone)

Tick in `results.md`. Each links to the spec scenario.

US1: [ ] sign in works [ ] wrong password shows an error [ ] session survives killing and reopening the app
[ ] signed-out user cannot open a game (kill the session in the dashboard and retry) [ ] sign out clears it.

US2: [ ] landscape lock on entry, restored on exit [ ] screen stays awake 15 minutes [ ] 20 s load timeout shows
an error and Retry works (test by switching Wi-Fi off before Start) [ ] Back or Exit asks for confirmation and logs
`abandoned` [ ] navigation to a foreign address is blocked and logged (use a test page that links out, or inspect
the `nav_blocked` entries).

US3: [ ] Stage 1 gamepad visible and every button works [ ] Stage 2 overlay: every button works, haptic on press
[ ] three buttons together register [ ] sliding a thumb across the d-pad switches direction cleanly
[ ] overlay clears when the session ends [ ] overlay stays inside safe areas on a phone with a notch.

US4: [ ] frame samples recorded each second [ ] log written on completion, on Exit, on a forced app kill (relaunch
shows the recovered-session banner) [ ] share sheet works [ ] metrics-off run has no frame samples.

US5: [ ] screenshots 1, 2, 3 appear at T-15, T-10 and the end (check timestamps in the log and the storage objects)
[ ] disconnect Wi-Fi during upload: three attempts logged, then a clear failure [ ] reader score equals human score.

US7: [ ] sign-up completes in the WebView, human check shown and passed [ ] fallback opens in the system browser
[ ] outcome note saved.

## 7. Parity tests (hosted mode, after D3)

Run with the hosted route and the page's anti-cheat enabled. Expected values come from running the same action in
a desktop browser tab first, so the comparison is mobile against web, not against a guess.

| Action | Web reference | Expected on phone | Check |
|---|---|---|---|
| Home button, 10 s, return | tab switch 10 s | same count of focus losses and same blur time | verdict and `focusEvents` |
| Pull down notification shade, 5 s | window blur | one focus loss | log |
| Incoming call, answer 20 s, hang up | tab hidden 20 s | one focus loss over the game's `maxBlurMs` rule | log |
| Screen lock, 10 s | tab hidden | same as web | log |
| App switcher, return | tab switch | same as web | log |
| Rotate during play | resize | no focus loss | log |
| Press 5 buttons by touch | 5 key presses | engine counts 5 inputs | `input:observed`, verdict evidence |
| Hold and mash at the game's `maxAPS` + 20 percent | keyboard mash | flagged the same way | verdict |
| Touch after the timer ends (Stage 1 and Stage 2) | keyboard after end | ignored | no score change, no key events after `session:end` |

Anything that differs is a parity defect (spec section 5). A parity defect is a stop for scored play on that
platform until fixed.

## 8. Verdict procedure

1. For each phone, each game, each measure, apply the verdict rule in spec section 7: go, fix or stop.
2. Write the number, the method, the control value and the evidence link in the same row.
3. Write the overall recommendation only after every row is filled or explicitly marked "not measured" with a reason.
4. William signs off the pass marks before test week (Q7) and receives the filled `results.md` for the review.

## 9. Known limits (state them in the review)

- In-app fps is an animation-frame rate, and in-app touch delay is a lower bound. The video is the ground truth for latency.
- iPhone thermal and control data may be missing without a Mac.
- Frame mode is not a scored-play path: it has no anti-cheat. It proves performance and capture only.
- Touch coordinates in the overlay use `pageX/pageY` minus the overlay offset; verify d-pad accuracy per phone (US3).
- The EmulatorJS CDN and the ROM host add network variance to PM-7.
