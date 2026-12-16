// Traces to: FR-016, FR-031, PR-4
import { buildSchedule, dueActions, remainingSeconds } from './schedule';

describe('buildSchedule', () => {
  it('captures at T-15 (1), T-10 (2) and the end (3) for a normal session', () => {
    expect(buildSchedule(900)).toEqual([
      { atRemainingSec: 15, index: 1 },
      { atRemainingSec: 10, index: 2 },
      { atRemainingSec: 0, index: 3 },
    ]);
  });

  it('skips mid-session captures that would fall before the start', () => {
    expect(buildSchedule(12)).toEqual([
      { atRemainingSec: 10, index: 2 },
      { atRemainingSec: 0, index: 3 },
    ]);
    expect(buildSchedule(5)).toEqual([{ atRemainingSec: 0, index: 3 }]);
  });

  it('rejects a non-positive duration', () => {
    expect(() => buildSchedule(0)).toThrow();
  });
});

describe('dueActions', () => {
  const schedule = buildSchedule(900);

  it('returns nothing before the first mark', () => {
    expect(dueActions(schedule, 16, new Set())).toEqual([]);
  });

  it('returns a mark when remaining reaches it, once', () => {
    const fired = new Set<number>();
    const first = dueActions(schedule, 15, fired);
    expect(first.map((a) => a.index)).toEqual([1]);
    first.forEach((a) => fired.add(a.index));
    expect(dueActions(schedule, 14, fired)).toEqual([]);
  });

  it('catches up on marks skipped by a late tick (timer throttled in background)', () => {
    expect(dueActions(schedule, 9, new Set()).map((a) => a.index)).toEqual([1, 2]);
  });

  it('fires the end action at zero', () => {
    const fired = new Set([1, 2]);
    expect(dueActions(schedule, 0, fired).map((a) => a.index)).toEqual([3]);
  });
});

describe('remainingSeconds', () => {
  it('is based on wall clock so background throttling cannot stretch a session', () => {
    expect(remainingSeconds(1_000_000, 900, 1_000_000)).toBe(900);
    expect(remainingSeconds(1_000_000, 900, 1_000_000 + 899_100)).toBe(1);
    expect(remainingSeconds(1_000_000, 900, 1_000_000 + 2_000_000)).toBe(0);
  });
});
