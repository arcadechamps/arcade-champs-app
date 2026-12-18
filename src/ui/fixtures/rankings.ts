// Implements: FR-075. Fixed sample rows for layout only. Every row is test data and the screen says so. Nothing here is live.
export interface TestRank {
  rank: number;
  player: string;
  game: string;
  score: number;
}

export const TEST_RANKINGS: TestRank[] = [
  { rank: 1, player: 'test_player_1', game: 'OutRun', score: 6700 },
  { rank: 2, player: 'test_player_2', game: 'After Burner II', score: 6420 },
  { rank: 3, player: 'test_player_3', game: 'Metal Slug X', score: 6180 },
  { rank: 4, player: 'test_player_4', game: 'Sunset Riders', score: 5940 },
];
