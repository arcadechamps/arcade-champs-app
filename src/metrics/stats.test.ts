// Traces to: FR-055, spec section 7 (PM-1, PM-2, PM-5, PM-7)
import { average, countStalls, evaluatePassMarks, onePercentLow, percentile, summarise } from './stats';

describe('average', () => {
  it('averages and handles empty', () => {
    expect(average([1, 2, 3])).toBe(2);
    expect(average([])).toBe(0);
  });
});

describe('percentile (nearest rank)', () => {
  it('computes p50 and p95', () => {
    const v = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(v, 50)).toBe(50);
    expect(percentile(v, 95)).toBe(95);
  });
  it('does not mutate the input and handles empty', () => {
    const v = [3, 1, 2];
    percentile(v, 50);
    expect(v).toEqual([3, 1, 2]);
    expect(percentile([], 95)).toBe(0);
  });
  it('handles a single value', () => {
    expect(percentile([7], 95)).toBe(7);
  });
});

describe('onePercentLow', () => {
  it('averages the lowest 1 percent of samples', () => {
    const fps = [...Array(990).fill(60), ...Array(10).fill(30)];
    expect(onePercentLow(fps)).toBe(30);
  });
  it('uses at least one sample', () => {
    expect(onePercentLow([60, 59, 20])).toBe(20);
  });
  it('is 0 for no samples', () => {
    expect(onePercentLow([])).toBe(0);
  });
});

describe('countStalls', () => {
  it('counts per-second max gaps over the threshold', () => {
    expect(countStalls([16, 40, 1200, 999, 1000, 2500])).toBe(2);
  });
  it('accepts a custom threshold', () => {
    expect(countStalls([100, 200, 300], 150)).toBe(2);
  });
});

describe('summarise', () => {
  it('builds the summary used on the end screen', () => {
    const s = summarise({
      fps: [60, 60, 30, 60],
      maxGaps: [20, 20, 1500, 20],
      inputDelays: [10, 20, 30, 40, 50],
      batteryStart: 0.9,
      batteryEnd: 0.85,
    });
    expect(s.avgFps).toBeCloseTo(52.5, 5);
    expect(s.p1LowFps).toBe(30);
    expect(s.stallsOver1s).toBe(1);
    expect(s.delayP50).toBe(30);
    expect(s.delayP95).toBe(50);
    expect(s.batteryDeltaPct).toBeCloseTo(5, 5);
  });

  it('gives null battery change when a reading is missing', () => {
    const s = summarise({ fps: [], maxGaps: [], inputDelays: [], batteryStart: null, batteryEnd: 0.5 });
    expect(s.batteryDeltaPct).toBeNull();
    expect(s.avgFps).toBe(0);
  });
});

describe('evaluatePassMarks', () => {
  const good = {
    avgFps: 59.5, p1LowFps: 50, stallsOver1s: 0, delayP50: 20, delayP95: 40, batteryDeltaPct: 7,
  };

  it('passes a healthy 60 fps session', () => {
    const r = evaluatePassMarks(good, { nativeFps: 60, tapToReadyMs: 3500 });
    expect(Object.fromEntries(r.map((x) => [x.id, x.status]))).toEqual({
      'PM-1': 'pass', 'PM-2': 'pass', 'PM-5': 'pass', 'PM-7': 'pass',
    });
  });

  it('scales the frame mark to the core native rate', () => {
    // 57.6 is 92% of 62.6 fails, but passes for a 50 fps core
    const s = { ...good, avgFps: 47, p1LowFps: 38 };
    expect(evaluatePassMarks(s, { nativeFps: 50, tapToReadyMs: 1000 }).find((x) => x.id === 'PM-1')!.status).toBe('pass');
    expect(evaluatePassMarks(s, { nativeFps: 60, tapToReadyMs: 1000 }).find((x) => x.id === 'PM-1')!.status).toBe('fail');
  });

  it('fails PM-1 on any stall over one second', () => {
    expect(evaluatePassMarks({ ...good, stallsOver1s: 1 }, { nativeFps: 60, tapToReadyMs: 1 }).find((x) => x.id === 'PM-1')!.status).toBe('fail');
  });

  it('fails PM-2, PM-5 and PM-7 beyond their limits', () => {
    const r = evaluatePassMarks({ ...good, delayP95: 51, batteryDeltaPct: 10.5 }, { nativeFps: 60, tapToReadyMs: 5200 });
    const m = Object.fromEntries(r.map((x) => [x.id, x.status]));
    expect(m['PM-2']).toBe('fail');
    expect(m['PM-5']).toBe('fail');
    expect(m['PM-7']).toBe('fail');
  });

  it('marks measures without data as n/a', () => {
    const r = evaluatePassMarks({ ...good, batteryDeltaPct: null, delayP95: 0 }, { nativeFps: 60, tapToReadyMs: null }, { inputSamples: 0 });
    const m = Object.fromEntries(r.map((x) => [x.id, x.status]));
    expect(m['PM-5']).toBe('n/a');
    expect(m['PM-7']).toBe('n/a');
    expect(m['PM-2']).toBe('n/a');
  });
});
