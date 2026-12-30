// FR-104: rule engine. Run: deno test --config backend/supabase/functions/deno.json backend/supabase/functions/tests
import { assert, assertEquals } from './assert.ts';
import { evaluate, focusLoss, longestGap, maxInWindow, speedWindows, type RuleContext, type RuleRow } from '../_shared/rules.ts';
import { emptyEvidence, type Evidence } from '../_shared/telemetry.ts';

const ctx = (over: Partial<RuleContext> = {}): RuleContext => ({
  durationMs: 600_000,
  hasFinalShot: true,
  score: 1000,
  score2: null,
  pageVersion: 'play-1.0.1',
  pageVersions: [{ version: 'play-1.0.1', status: 'current' }, { version: 'play-1.0.0', status: 'retired' }],
  ...over,
});
const rule = (code: string, mode: RuleRow['mode'], threshold: Record<string, unknown> = {}): RuleRow => ({ code, mode, threshold });
const presses = (times: number[]): Evidence => ({ ...emptyEvidence(), inputs: times.map((t) => ({ t, p: 0, i: 0, s: 'touch' as const })) });
/** A normal human-like session: one press every 400 ms for 10 minutes. */
const normal = () => presses(Array.from({ length: 1500 }, (_, k) => 200 + k * 400));

Deno.test('window and gap helpers', () => {
  assertEquals(maxInWindow([0, 100, 200, 999, 1000, 1500], 1000), 4);
  assertEquals(maxInWindow([], 1000), 0);
  assertEquals(longestGap([0, 100, 5100, 5200]), 5000);
});

Deno.test('a normal session is clean and eligible under the default rules', () => {
  const r = evaluate(normal(), ctx(), [
    rule('LATE_OR_MISSING_FINAL_SHOT', 'reject'), rule('PLAY_OVER_DEADLINE', 'flag', { graceSeconds: 30 }),
    rule('MIN_INPUTS', 'flag', { min: 10 }), rule('MAX_APS', 'flag', { max: 30 }), rule('BURST', 'flag', { max: 50 }),
    rule('AFK', 'flag', { maxIdleMs: 15_000 }), rule('PAGE_VERSION', 'flag'), rule('SPEED_RESET', 'flag', { max: 0 }),
  ]);
  assertEquals(r.verdict, 'clean');
  assertEquals(r.eligible, true);
  assertEquals(r.reasons, []);
});

Deno.test('shadow mode records a violation but never changes the verdict', () => {
  const r = evaluate(presses([1, 2, 3]), ctx(), [rule('MIN_INPUTS', 'shadow', { min: 10 })]);
  assertEquals(r.verdict, 'clean');
  assertEquals(r.results.MIN_INPUTS.violated, true);
  assertEquals(r.results.MIN_INPUTS.value, 3);
});

Deno.test('flag mode makes the session suspected but keeps it eligible', () => {
  const r = evaluate(presses([1, 2, 3]), ctx(), [rule('MIN_INPUTS', 'flag', { min: 10 })]);
  assertEquals([r.verdict, r.eligible, r.reasons], ['suspected', true, ['MIN_INPUTS']]);
});

Deno.test('a missing final screenshot rejects: not eligible, never "confirmed"', () => {
  const r = evaluate(normal(), ctx({ hasFinalShot: false, score: null }), [rule('LATE_OR_MISSING_FINAL_SHOT', 'reject')]);
  assertEquals([r.verdict, r.eligible], ['suspected', false]);
});

Deno.test('an unread score is never eligible even with no rule violated', () => {
  assertEquals(evaluate(normal(), ctx({ score: null }), []).eligible, false);
});

Deno.test('off rules are not evaluated at all', () => {
  const r = evaluate(presses([]), ctx(), [rule('MIN_INPUTS', 'off', { min: 10 })]);
  assertEquals(r.results.MIN_INPUTS, undefined);
});

Deno.test('autofire-like input trips MAX_APS and BURST', () => {
  const ev = presses(Array.from({ length: 200 }, (_, k) => 10_000 + k * 20)); // 50 presses per second
  const r = evaluate(ev, ctx(), [rule('MAX_APS', 'flag', { max: 30 }), rule('BURST', 'flag', { max: 50, windowMs: 2000 })]);
  assertEquals(r.results.MAX_APS.value, 50);
  assert(r.results.BURST.violated);
});

Deno.test('input after the deadline plus grace is caught', () => {
  const ev = presses([1000, 600_000 + 31_000]);
  assertEquals(evaluate(ev, ctx(), [rule('PLAY_OVER_DEADLINE', 'flag', { graceSeconds: 30 })]).results.PLAY_OVER_DEADLINE.value, 1);
});

Deno.test('focus loss counts background periods and their length', () => {
  const f = [{ t: 0, state: 'active' as const }, { t: 1000, state: 'inactive' as const }, { t: 1500, state: 'background' as const },
    { t: 6500, state: 'active' as const }, { t: 9000, state: 'background' as const }, { t: 10_000, state: 'active' as const }];
  assertEquals(focusLoss(f, null), { count: 2, hiddenMs: 6000 });
  const ev = { ...normal(), focus: f };
  assertEquals(evaluate(ev, ctx(), [rule('FOCUS_LOSS', 'flag', { maxCount: 1, maxHiddenMs: 30_000 })]).reasons, ['FOCUS_LOSS']);
});

const frames = (pairs: [frame: number, raf: number][], stepMs = 2000) =>
  pairs.map(([frame, raf], k) => ({ frame, raf, perf: k * stepMs, wall: 1e12 + k * stepMs, hidden: 0 as const }));

Deno.test('speed: normal 60 fps is not anomalous', () => {
  const f = frames(Array.from({ length: 10 }, (_, k) => [k * 120, k * 120]));
  assertEquals(speedWindows(f, {}), { eligible: 9, anomalous: 0, minRatio: 1, maxRatio: 1 });
});

Deno.test('speed: a slow phone (both rates low) is not judged, so it is never flagged', () => {
  const f = frames(Array.from({ length: 10 }, (_, k) => [k * 60, k * 60])); // 30 fps everywhere
  assertEquals(speedWindows(f, {}).eligible, 0);
});

Deno.test('speed: slow motion (emulator slow, screen healthy) is flagged after 3 windows', () => {
  const f = frames(Array.from({ length: 10 }, (_, k) => [k * 60, k * 120])); // emulator 30 fps, screen 60
  const r = evaluate({ ...emptyEvidence(), frames: f }, ctx(), [rule('SPEED_ANOMALY', 'flag', { minWindows: 3 })]);
  assertEquals((r.results.SPEED_ANOMALY.value as { anomalous: number }).anomalous, 9);
  assertEquals(r.verdict, 'suspected');
});

Deno.test('speed: hidden samples and missing frame numbers are skipped', () => {
  const f = frames([[0, 0], [120, 120], [240, 240]]).map((x, k) => ({ ...x, hidden: (k === 1 ? 1 : 0) as 0 | 1 }));
  assertEquals(speedWindows(f, {}).eligible, 0);
  const g = frames([[0, 0], [120, 120]]).map((x) => ({ ...x, frame: null }));
  assertEquals(speedWindows(g, {}).eligible, 0);
});

Deno.test('score lower than at screenshot 2 is implausible', () => {
  const r = evaluate(normal(), ctx({ score: 500, score2: 900 }), [rule('SCORE_IMPLAUSIBLE', 'flag')]);
  assertEquals(r.reasons, ['SCORE_IMPLAUSIBLE']);
});

Deno.test('retired or unknown page versions are flagged', () => {
  assertEquals(evaluate(normal(), ctx({ pageVersion: 'play-1.0.0' }), [rule('PAGE_VERSION', 'flag')]).reasons, ['PAGE_VERSION']);
  assertEquals(evaluate(normal(), ctx({ pageVersion: null }), [rule('PAGE_VERSION', 'flag')]).reasons, ['PAGE_VERSION']);
});

Deno.test('blocked hotkeys are counted but never flag without an explicit max', () => {
  const ev = { ...normal(), blocked: 40 };
  const r = evaluate(ev, ctx(), [rule('BLOCKED_HOTKEY', 'flag')]);
  assertEquals([r.verdict, r.results.BLOCKED_HOTKEY.value], ['clean', 40]);
});

Deno.test('the result is the same whatever order the rules arrive in', () => {
  const rules = [rule('MIN_INPUTS', 'flag', { min: 10 }), rule('MAX_APS', 'flag', { max: 1 }), rule('PAGE_VERSION', 'reject')];
  const a = evaluate(presses([1, 2]), ctx({ pageVersion: 'x' }), rules);
  const b = evaluate(presses([1, 2]), ctx({ pageVersion: 'x' }), [...rules].reverse());
  assertEquals(a, b);
});
