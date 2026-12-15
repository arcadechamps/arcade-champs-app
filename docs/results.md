# Arcade Champs Mobile: Phase 1 Results

Template v0.2 · Fill after each session. Do not edit measured numbers once entered; append notes instead
(constitution Art. X.3). Method: [test-plan.md](test-plan.md). Marks: [spec.md](spec.md) section 7.

Build info (fill once per build): Expo SDK ___ · app version ___ · build type (dev client / preview) ___ ·
git commit ___ · play mode (frame / hosted) ___ · date ___.

Verdict key: **go** meets the mark · **fix** missed by up to 20 percent or on one phone, with a named remedy ·
**stop** missed by more than 20 percent or structural · **n/m** not measured (give the reason).

---

## A. Test phones

| ID | Model | OS version | RAM | WebView or Safari version | Tier (low / recent / iPhone) | Notes |
|---|---|---|---|---|---|---|
| P1 | | | | | | |
| P2 | | | | | | |
| P3 | | | | | | |

## B. Per phone summary (one table per phone)

### Phone P1: ______

| Measure | Game 1: ____ | Game 2: ____ | Game 3: ____ | Game 4: ____ | Control (browser) | Verdict | Evidence |
|---|---|---|---|---|---|---|---|
| PM-1 Frame rate (avg / 1% low / stalls, worst of 3) | | | | | | | |
| PM-2 Touch delay (video median ms; in-app p95 ms) | | | | | | | |
| PM-3 Audio (sync, crackle, iOS first tap) | | | | | | | |
| PM-4 Heat (highest thermal status; warning) | | | | | | | |
| PM-5 Battery (mean % per 15 min) | | | | | | | |
| PM-6 Score reader (matches human, n of 3) | | | | | | | |
| PM-7 Load time (median of 5, s) | | | | | | | |
| Overhead (metrics off vs on, fps delta) | | | | | | | |

Phone verdict: ______ (go / fix / stop). Remedies and owners for any fix: ______

(Copy the table for P2 and P3.)

## C. Session log (one row per 15-minute session)

| Date | Phone | Game | Mode | Stage | Metrics | Session # | Order | Log file | Video file | Avg fps | 1% low | Stalls >1 s | Delay p95 | Video median ms | Battery % | Thermal max | Reader | Human | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | | | | | | | | | | |

## D. Latency tap table (PM-2, 20 taps per session)

Session: ______ · Frames per tap (240 fps video): 
1 __ 2 __ 3 __ 4 __ 5 __ 6 __ 7 __ 8 __ 9 __ 10 __ 11 __ 12 __ 13 __ 14 __ 15 __ 16 __ 17 __ 18 __ 19 __ 20 __
Median frames: __ → ms = frames x 1000 / 240 = __

## E. Parity and interruption results (hosted mode)

| Action | Web reference result | Phone result | Same? | Evidence |
|---|---|---|---|---|
| Home button 10 s | | | | |
| Notification shade 5 s | | | | |
| Phone call 20 s | | | | |
| Screen lock 10 s | | | | |
| App switcher | | | | |
| Rotation | | | | |
| 5 touch presses counted | | | | |
| APS limit + 20% flagged | | | | |
| Input after end ignored (Stage 1, Stage 2) | | | | |

## F. Functional checklists

Copy section 6 of the test plan per phone and per build, tick, and note failures.

## G. Sign-up human check

| Phone | In WebView | Cause if failed | System browser fallback | Note file |
|---|---|---|---|---|
| | | | | |

## H. Open defects

| ID | Found on | Description | Spec ref | Owner | Status |
|---|---|---|---|---|---|

## I. Recommendation for the review

Overall: GO / NO-GO / GO WITH FIXES. Reasons (cite rows): ______
Hosted or bundled page for the next phase (ADR-002): ______
Decision by William Pass on ______ (date).
