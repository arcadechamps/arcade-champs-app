// Anti-cheat rule engine (FR-104). Pure and deterministic: same evidence + same rules => same result.
// Each rule measures one value from server-held evidence; its mode decides what a violation does:
//   off: not evaluated · shadow: recorded only · flag: verdict 'suspected' · reject: 'suspected' and not eligible.
// 'confirmed' is never set automatically; only an admin review confirms cheating.
import type { Evidence } from './telemetry.ts';

export type RuleMode = 'off' | 'shadow' | 'flag' | 'reject';
export interface RuleRow { code: string; threshold: Record<string, unknown>; mode: RuleMode }

export interface RuleContext {
  durationMs: number;
  /** server facts */
  hasFinalShot: boolean;
  score: number | null;
  /** score read from screenshot 2, when the server read it */
  score2: number | null;
  pageVersion: string | null;
  pageVersions: { version: string; status: 'current' | 'allowed' | 'retired' }[];
}

export interface RuleResult {
  mode: RuleMode;
  value: unknown;
  threshold: Record<string, unknown>;
  violated: boolean;
}

export interface Verdict {
  verdict: 'clean' | 'suspected';
  eligible: boolean;
  reasons: string[];
  results: Record<string, RuleResult>;
}

const n = (t: Record<string, unknown>, key: string, fallback: number): number => {
  const v = t[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
};

/** Largest number of timestamps inside any window of `windowMs` (inclusive start, exclusive end). */
export function maxInWindow(times: number[], windowMs: number): number {
  let best = 0;
  let lo = 0;
  for (let hi = 0; hi < times.length; hi++) {
    while (times[hi] - times[lo] >= windowMs) lo++;
    best = Math.max(best, hi - lo + 1);
  }
  return best;
}

/** Longest gap between consecutive presses during play. */
export function longestGap(times: number[]): number {
  let best = 0;
  for (let k = 1; k < times.length; k++) best = Math.max(best, times[k] - times[k - 1]);
  return best;
}

/** Count of background periods and their total length, from app focus events (device clock, durations only). */
export function focusLoss(focus: Evidence['focus'], endT: number | null): { count: number; hiddenMs: number } {
  let count = 0;
  let hiddenMs = 0;
  let since: number | null = null;
  for (const f of focus) {
    if (f.state === 'background' && since === null) {
      count++;
      since = f.t;
    } else if (f.state === 'active' && since !== null) {
      hiddenMs += Math.max(0, f.t - since);
      since = null;
    }
  }
  if (since !== null && endT !== null) hiddenMs += Math.max(0, endT - since);
  return { count, hiddenMs };
}

/**
 * Emulator speed check. A slow phone lowers both the animation-frame rate and the emulator frame rate; a
 * slow-motion or fast-forward hack changes only the emulator rate while animation frames stay healthy.
 * Only windows of at least 1 s with a healthy animation-frame rate and the page visible are judged.
 */
export function speedWindows(frames: Evidence['frames'], t: Record<string, unknown>) {
  const nativeFps = n(t, 'nativeFps', 60);
  const minRatio = n(t, 'minRatio', 0.85);
  const maxRatio = n(t, 'maxRatio', 1.15);
  const minRaf = n(t, 'minRafPerSecond', 45);
  let eligible = 0;
  let anomalous = 0;
  let minSeen: number | null = null;
  let maxSeen: number | null = null;
  for (let k = 1; k < frames.length; k++) {
    const a = frames[k - 1];
    const b = frames[k];
    if (a.frame === null || b.frame === null || a.hidden || b.hidden) continue;
    const dtMs = b.perf - a.perf;
    if (dtMs < 1000 || dtMs > 10_000) continue;
    const rafPerSec = ((b.raf - a.raf) * 1000) / dtMs;
    if (rafPerSec < minRaf) continue;
    const emuPerSec = ((b.frame - a.frame) * 1000) / dtMs;
    const ratio = emuPerSec / nativeFps;
    eligible++;
    minSeen = minSeen === null ? ratio : Math.min(minSeen, ratio);
    maxSeen = maxSeen === null ? ratio : Math.max(maxSeen, ratio);
    if (ratio < minRatio || ratio > maxRatio) anomalous++;
  }
  const round = (x: number | null) => (x === null ? null : Math.round(x * 1000) / 1000);
  return { eligible, anomalous, minRatio: round(minSeen), maxRatio: round(maxSeen) };
}

type Measure = (ev: Evidence, ctx: RuleContext, t: Record<string, unknown>) => { value: unknown; violated: boolean };

export const MEASURES: Record<string, Measure> = {
  LATE_OR_MISSING_FINAL_SHOT: (_ev, ctx) => ({ value: ctx.hasFinalShot, violated: !ctx.hasFinalShot }),

  PLAY_OVER_DEADLINE: (ev, ctx, t) => {
    const limit = ctx.durationMs + n(t, 'graceSeconds', 30) * 1000;
    const late = ev.inputs.filter((e) => e.t > limit).length;
    return { value: late, violated: late > 0 };
  },

  MIN_INPUTS: (ev, _ctx, t) => ({ value: ev.inputs.length, violated: ev.inputs.length < n(t, 'min', 10) }),

  MAX_APS: (ev, _ctx, t) => {
    const v = maxInWindow(ev.inputs.map((e) => e.t), n(t, 'windowMs', 1000));
    return { value: v, violated: v > n(t, 'max', 30) };
  },

  BURST: (ev, _ctx, t) => {
    const v = maxInWindow(ev.inputs.map((e) => e.t), n(t, 'windowMs', 2000));
    return { value: v, violated: v > n(t, 'max', 50) };
  },

  AFK: (ev, ctx, t) => {
    const times = ev.inputs.map((e) => e.t).filter((x) => x <= ctx.durationMs);
    const v = longestGap(times);
    return { value: v, violated: v > n(t, 'maxIdleMs', 15_000) };
  },

  FOCUS_LOSS: (ev, _ctx, t) => {
    const end = ev.focus.length ? ev.focus[ev.focus.length - 1].t : null;
    const v = focusLoss(ev.focus, end);
    return { value: v, violated: v.count > n(t, 'maxCount', 5) || v.hiddenMs > n(t, 'maxHiddenMs', 30_000) };
  },

  SPEED_ANOMALY: (ev, _ctx, t) => {
    const v = speedWindows(ev.frames, t);
    const violated = v.anomalous >= n(t, 'minWindows', 3) && v.eligible > 0 && v.anomalous / v.eligible >= n(t, 'minShare', 0.1);
    return { value: v, violated };
  },

  SPEED_RESET: (ev, _ctx, t) => ({ value: ev.speedResets, violated: ev.speedResets > n(t, 'max', 0) }),

  BLOCKED_HOTKEY: (ev, _ctx, t) => ({ value: ev.blocked, violated: typeof t.max === 'number' && ev.blocked > (t.max as number) }),

  SCORE_IMPLAUSIBLE: (_ev, ctx, t) => {
    const reasons: string[] = [];
    if (ctx.score !== null && ctx.score2 !== null && ctx.score < ctx.score2) reasons.push('final_below_shot2');
    const maxPps = t.maxPointsPerSecond;
    if (ctx.score !== null && typeof maxPps === 'number' && ctx.score / Math.max(1, ctx.durationMs / 1000) > maxPps) {
      reasons.push('rate_above_limit');
    }
    return { value: { score: ctx.score, score2: ctx.score2, reasons }, violated: reasons.length > 0 };
  },

  PAGE_VERSION: (_ev, ctx) => {
    const row = ctx.pageVersions.find((p) => p.version === ctx.pageVersion);
    const ok = !!row && row.status !== 'retired';
    return { value: ctx.pageVersion, violated: !ok };
  },
};

/** Applies every known rule in `rules`. Unknown codes and SESSION_TIMING / NO_SESSION are skipped. */
export function evaluate(ev: Evidence, ctx: RuleContext, rules: RuleRow[]): Verdict {
  const results: Record<string, RuleResult> = {};
  const reasons: string[] = [];
  let flagged = false;
  let rejected = false;
  for (const rule of [...rules].sort((a, b) => a.code.localeCompare(b.code))) {
    const measure = MEASURES[rule.code];
    if (!measure || rule.mode === 'off') continue;
    const { value, violated } = measure(ev, ctx, rule.threshold ?? {});
    results[rule.code] = { mode: rule.mode, value, threshold: rule.threshold ?? {}, violated };
    if (!violated || rule.mode === 'shadow') continue;
    reasons.push(rule.code);
    flagged = true;
    if (rule.mode === 'reject') rejected = true;
  }
  const eligible = !rejected && ctx.score !== null;
  return { verdict: flagged ? 'suspected' : 'clean', eligible, reasons, results };
}
