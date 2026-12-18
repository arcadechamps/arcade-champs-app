// Traces to: FR-073 (Free Play lists the games from FR-003, searchable by title)
import { filterGames } from './gameFilter';

const games = [
  { id: '1', title: 'OutRun ' },
  { id: '2', title: 'Metal Slug X' },
  { id: '3', title: 'After Burner II' },
];

describe('filterGames', () => {
  it('returns every game for an empty or blank query', () => {
    expect(filterGames(games, '')).toHaveLength(3);
    expect(filterGames(games, '   ')).toHaveLength(3);
  });

  it('matches part of a title, ignoring case and surrounding spaces', () => {
    expect(filterGames(games, '  metal ').map((g) => g.id)).toEqual(['2']);
  });

  it('keeps the original order', () => {
    expect(filterGames(games, 'r').map((g) => g.id)).toEqual(['1', '3']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterGames(games, 'tetris')).toEqual([]);
  });
});
