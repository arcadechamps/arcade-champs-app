// Traces to: FR-079 (freshness), FR-080 (thumbnail URL), FR-081 (top score per game), FR-073 (platform chips).
import { formatScore, isFresh, platformFor, thumbnailUrl, topScoresByGame } from './catalog';

const BASE = 'https://abc.supabase.co';

describe('thumbnailUrl (FR-080)', () => {
  it('builds a resized render URL from the bucket path', () => {
    expect(thumbnailUrl(BASE, 'sunset-riders-1.webp', { width: 600, height: 338 })).toBe(
      'https://abc.supabase.co/storage/v1/render/image/public/game-thumbnails/sunset-riders-1.webp?width=600&height=338&resize=cover&quality=70',
    );
  });

  it('encodes unsafe characters in the path but keeps folders', () => {
    expect(thumbnailUrl(BASE, 'covers/Out Run.png', { width: 10, height: 10 })).toContain('/game-thumbnails/covers/Out%20Run.png?');
  });

  it('returns null for a missing or blank path', () => {
    expect(thumbnailUrl(BASE, null, { width: 1, height: 1 })).toBeNull();
    expect(thumbnailUrl(BASE, '  ', { width: 1, height: 1 })).toBeNull();
  });

  it('passes an absolute https URL through unchanged', () => {
    expect(thumbnailUrl(BASE, 'https://cdn.example.com/a.png', { width: 1, height: 1 })).toBe('https://cdn.example.com/a.png');
  });
});

describe('topScoresByGame (FR-081)', () => {
  it('keeps the highest score per game with its display name', () => {
    const top = topScoresByGame([
      { game_id: 'g1', best_score: 500, display_name: 'B', username: null },
      { game_id: 'g1', best_score: 6700, display_name: 'A', username: null },
      { game_id: 'g2', best_score: 10, display_name: null, username: 'u2' },
    ]);
    expect(top).toEqual({ g1: { name: 'A', score: 6700 }, g2: { name: 'u2', score: 10 } });
  });

  it('names a player with no public name "Player" and skips rows without a game or score', () => {
    const top = topScoresByGame([
      { game_id: 'g1', best_score: 3, display_name: null, username: null },
      { game_id: null, best_score: 9, display_name: 'X', username: null },
      { game_id: 'g2', best_score: null, display_name: 'Y', username: null },
    ]);
    expect(top).toEqual({ g1: { name: 'Player', score: 3 } });
  });
});

describe('platformFor', () => {
  it.each([
    ['fceumm', 'NES'],
    ['nestopia', 'NES'],
    ['segaMD', 'Genesis'],
    ['genesis_plus_gx', 'Genesis'],
    ['snes9x', 'SNES'],
    ['mame2003_plus', 'Arcade'],
    ['fbneo', 'Arcade'],
    ['psx', 'PS1'],
    ['custom', 'Web'],
  ])('%s is %s', (core, label) => expect(platformFor(core)).toBe(label));

  it('falls back to the core name in upper case', () => {
    expect(platformFor('gba')).toBe('GBA');
  });
});

describe('isFresh (FR-079)', () => {
  it('is fresh inside the window and stale at or after it', () => {
    expect(isFresh(1000, 1000 + 599_999, 600_000)).toBe(true);
    expect(isFresh(1000, 1000 + 600_000, 600_000)).toBe(false);
  });

  it('is stale when never fetched', () => {
    expect(isFresh(null, 5, 600_000)).toBe(false);
  });
});

describe('formatScore', () => {
  it('groups thousands with commas', () => {
    expect(formatScore(6700)).toBe('6,700');
    expect(formatScore(1234567)).toBe('1,234,567');
    expect(formatScore(42)).toBe('42');
  });
});
