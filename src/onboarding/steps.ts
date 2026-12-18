// Implements: FR-076. Pure copy for the three onboarding screens. Neutral wording only (plan 11.3, Q11 pending).

export interface OnboardingStep {
  counter: string;
  title: string;
  body: string;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    counter: '01 / 03',
    title: 'Classic Arcade, Reimagined',
    body: 'Jump into iconic retro titles like OutRun, Metal Slug X and After Burner II, with zero setup.',
  },
  {
    counter: '02 / 03',
    title: 'Fair Play, Every Run',
    body: 'Timed 5-minute sessions, protected by live Anti-Cheat verification.',
  },
  {
    counter: '03 / 03',
    title: 'Chase the Top Scores',
    body: 'Every game shows its best score. Play for free and try to beat it.',
  },
];
