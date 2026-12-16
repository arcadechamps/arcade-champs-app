// Implements: FR-016, FR-031, PR-4. Same marks as the website's ContestPlay countdown.
export interface ScheduleItem {
  atRemainingSec: number;
  index: 1 | 2 | 3;
}

export function buildSchedule(durationSec: number): ScheduleItem[] {
  if (!(durationSec > 0)) throw new Error('durationSec must be positive');
  const items: ScheduleItem[] = [];
  if (durationSec > 15) items.push({ atRemainingSec: 15, index: 1 });
  if (durationSec > 10) items.push({ atRemainingSec: 10, index: 2 });
  items.push({ atRemainingSec: 0, index: 3 });
  return items;
}

/** Everything due at or before `remainingSec` that has not fired. Catches up after a throttled timer. */
export function dueActions(schedule: readonly ScheduleItem[], remainingSec: number, fired: ReadonlySet<number>): ScheduleItem[] {
  return schedule.filter((s) => remainingSec <= s.atRemainingSec && !fired.has(s.index));
}

/** Wall-clock based, so background throttling cannot stretch a session. */
export function remainingSeconds(startMs: number, durationSec: number, nowMs: number): number {
  return Math.max(0, Math.ceil((startMs + durationSec * 1000 - nowMs) / 1000));
}
