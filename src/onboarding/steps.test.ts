// Traces to: FR-076 (three onboarding screens), FR-070, plan 11.3 (Phase 1 copy has no prize or money wording),
// FR-075 (Live Leaderboard is not live in Phase 1), FR-081 (top scores are the only score shown on the menus)
import { findForbiddenWords } from '@/ui/copyGuard';
import { ONBOARDING_STEPS } from './steps';

describe('ONBOARDING_STEPS', () => {
  it('has exactly three steps', () => {
    expect(ONBOARDING_STEPS).toHaveLength(3);
  });

  it('numbers each step out of three, in order', () => {
    expect(ONBOARDING_STEPS.map((s) => s.counter)).toEqual(['01 / 03', '02 / 03', '03 / 03']);
  });

  it('uses neutral copy on every step', () => {
    for (const step of ONBOARDING_STEPS) {
      expect(findForbiddenWords(`${step.title} ${step.body}`)).toEqual([]);
    }
  });

  it('does not promise live rankings, which Phase 1 does not read (FR-075)', () => {
    for (const step of ONBOARDING_STEPS) {
      expect(`${step.title} ${step.body}`.toLowerCase()).not.toMatch(/rank|live (?!anti)/);
    }
  });
});
