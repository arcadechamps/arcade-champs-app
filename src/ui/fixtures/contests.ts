// Implements: FR-074. Fixed test cards for layout only. No fee, prize, payment or contest code lives here (Art. II).
export interface TestContest {
  id: string;
  title: string;
  game: string;
  duration: string;
}

export const TEST_CONTESTS: TestContest[] = [
  { id: 'test-weekend', title: 'Weekend Test Challenge', game: 'OutRun', duration: '5 min' },
  { id: 'test-autumn', title: 'Autumn Test Challenge', game: 'Metal Slug X', duration: '5 min' },
];
