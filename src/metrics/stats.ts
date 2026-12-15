// Implements: FR-055 and the in-app part of spec section 7 (PM-1, PM-2, PM-5, PM-7).

export const average = (v: readonly number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/** Nearest-rank percentile. Does not mutate the input. */
export function percentile(values: readonly number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1];
}

/** Mean of the lowest 1 percent of per-second fps samples (at least one sample). */
export function onePercentLow(fps: readonly number[]): number {
  if (!fps.length) return 0;
  const n = Math.max(1, Math.ceil(fps.length * 0.01));
  return average([...fps].sort((a, b) => a - b).slice(0, n));
}

export const countStalls = (maxGapsMs: readonly number[], thresholdMs = 1000): number =>
  maxGapsMs.filter((g) => g > thresholdMs).length;

export interface Summary {
  avgFps: number;
  p1LowFps: number;
  stallsOver1s: number;
  delayP50: number;
  delayP95: number;
  batteryDeltaPct: number | null;
}

export function summarise(input: {
  fps: readonly number[];
  maxGaps: readonly number[];
  inputDelays: readonly number[];
  batteryStart: number | null;
  batteryEnd: number | null;
}): Summary {
  const { batteryStart, batteryEnd } = input;
  return {
    avgFps: average(input.fps),
    p1LowFps: onePercentLow(input.fps),
    stallsOver1s: countStalls(input.maxGaps),
    delayP50: percentile(input.inputDelays, 50),
    delayP95: percentile(input.inputDelays, 95),
    batteryDeltaPct: batteryStart == null || batteryEnd == null ? null : (batteryStart - batteryEnd) * 100,
  };
}

export type PassStatus = 'pass' | 'fail' | 'n/a';
export interface PassMarkResult {
  id: 'PM-1' | 'PM-2' | 'PM-5' | 'PM-7';
  label: string;
  status: PassStatus;
  detail: string;
}

/** Thresholds are the proposed marks in spec section 7; William signs them off (Q7). */
export const THRESHOLDS = {
  avgFpsRatio: 0.92,
  p1LowRatio: 0.75,
  inAppDelayP95Ms: 50,
  batteryPct: 10,
  loadMs: 5000,
} as const;

export function evaluatePassMarks(
  s: Summary,
  ctx: { nativeFps: number; tapToReadyMs: number | null },
  opts: { inputSamples?: number; frameSamples?: number } = {},
): PassMarkResult[] {
  const fpsMin = THRESHOLDS.avgFpsRatio * ctx.nativeFps;
  const lowMin = THRESHOLDS.p1LowRatio * ctx.nativeFps;
  const noFrames = opts.frameSamples === 0;
  const pm1ok = s.avgFps >= fpsMin && s.p1LowFps >= lowMin && s.stallsOver1s === 0;
  const noInput = opts.inputSamples === 0;

  return [
    {
      id: 'PM-1',
      label: 'Frame rate',
      status: noFrames ? 'n/a' : pm1ok ? 'pass' : 'fail',
      detail: `avg ${s.avgFps.toFixed(1)} (min ${fpsMin.toFixed(1)}), 1% low ${s.p1LowFps.toFixed(1)} (min ${lowMin.toFixed(1)}), stalls ${s.stallsOver1s} (max 0)`,
    },
    {
      id: 'PM-2',
      label: 'Touch delay (in-app)',
      status: noInput ? 'n/a' : s.delayP95 <= THRESHOLDS.inAppDelayP95Ms ? 'pass' : 'fail',
      detail: `p95 ${s.delayP95.toFixed(0)} ms (max ${THRESHOLDS.inAppDelayP95Ms}); video check still required`,
    },
    {
      id: 'PM-5',
      label: 'Battery',
      status: s.batteryDeltaPct == null ? 'n/a' : s.batteryDeltaPct <= THRESHOLDS.batteryPct ? 'pass' : 'fail',
      detail: s.batteryDeltaPct == null ? 'no reading' : `${s.batteryDeltaPct.toFixed(1)} % used (max ${THRESHOLDS.batteryPct})`,
    },
    {
      id: 'PM-7',
      label: 'Load time',
      status: ctx.tapToReadyMs == null ? 'n/a' : ctx.tapToReadyMs <= THRESHOLDS.loadMs ? 'pass' : 'fail',
      detail: ctx.tapToReadyMs == null ? 'not measured' : `${(ctx.tapToReadyMs / 1000).toFixed(1)} s (max ${THRESHOLDS.loadMs / 1000})`,
    },
  ];
}
