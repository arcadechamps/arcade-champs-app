// Traces to: FR-079 (fetch once, shared, kept on device, refresh when stale), FR-080, FR-081 (scores never block games).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchLeaderboardRows, fetchTestGames, type Game } from './games';
import { CATALOG_KEY, getCachedGame, getCatalog, loadCatalog, resetCatalogForTests } from './catalogStore';

jest.mock('./games', () => ({ fetchTestGames: jest.fn(), fetchLeaderboardRows: jest.fn() }));
jest.mock('./env', () => ({ getEnv: () => ({ supabaseUrl: 'https://abc.supabase.co' }) }));
jest.mock('expo-image', () => ({ Image: { prefetch: jest.fn().mockResolvedValue(true) } }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const games = fetchTestGames as jest.Mock;
const scores = fetchLeaderboardRows as jest.Mock;
const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;

const game = (over: Partial<Game> = {}): Game => ({
  id: 'g1',
  slug: 'outrun',
  title: 'Outrun ',
  core: 'segaMD',
  rom_path: 'outrun.zip',
  keymapping: null,
  description: 'Racer',
  thumbnail_path: 'outrun.webp',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  resetCatalogForTests();
  getItem.mockResolvedValue(null);
  setItem.mockResolvedValue(undefined);
  games.mockResolvedValue([game()]);
  scores.mockResolvedValue([{ game_id: 'g1', best_score: 6700, display_name: 'Ace', username: null }]);
});

it('shares one request between callers that load at the same time', async () => {
  await Promise.all([loadCatalog(), loadCatalog(), loadCatalog()]);
  expect(games).toHaveBeenCalledTimes(1);
  expect(scores).toHaveBeenCalledTimes(1);
});

it('builds catalogue entries with title, platform, thumbnail and top score', async () => {
  await loadCatalog();
  const [g] = getCatalog().games!;
  expect(g.title).toBe('Outrun');
  expect(g.platform).toBe('Genesis');
  expect(g.thumbnail).toContain('/game-thumbnails/outrun.webp?width=');
  expect(g.top).toEqual({ name: 'Ace', score: 6700 });
  expect(g.playable).toBe(true);
});

it('does not fetch again while the data is fresh, but does when forced', async () => {
  await loadCatalog();
  await loadCatalog();
  expect(games).toHaveBeenCalledTimes(1);
  await loadCatalog({ force: true });
  expect(games).toHaveBeenCalledTimes(2);
});

it('saves the list on the device and shows a saved list before the network answers', async () => {
  await loadCatalog();
  expect(setItem).toHaveBeenCalledWith(CATALOG_KEY, expect.any(String));
  // An old saved copy: shown at once, then refreshed from the network.
  const saved = JSON.stringify({ ...JSON.parse(setItem.mock.calls[0][1]), fetchedAt: 0 });

  resetCatalogForTests();
  getItem.mockResolvedValue(saved);
  let release!: (v: Game[]) => void;
  games.mockReturnValue(new Promise<Game[]>((r) => (release = r)));
  const pending = loadCatalog();
  await new Promise((r) => setTimeout(r, 0));
  expect(getCatalog().games?.[0].slug).toBe('outrun');
  release([game({ slug: 'tetris', id: 'g2', title: 'Tetris' })]);
  await pending;
  expect(getCatalog().games?.[0].slug).toBe('tetris');
});

it('keeps games when the score read fails', async () => {
  scores.mockRejectedValue(new Error('rpc down'));
  await loadCatalog();
  expect(getCatalog().games?.[0].top).toBeNull();
  expect(getCatalog().error).toBeNull();
});

it('keeps the last good list and reports the error when a refresh fails', async () => {
  await loadCatalog();
  games.mockRejectedValue(new Error('offline'));
  await loadCatalog({ force: true });
  expect(getCatalog().games).toHaveLength(1);
  expect(getCatalog().error).toBe('offline');
});

it('uses a saved copy younger than ten minutes without a network request', async () => {
  getItem.mockResolvedValue(JSON.stringify({ games: [{ ...game(), platform: 'Genesis', thumbnail: null, top: null, playable: true, unplayable: null }], fetchedAt: Date.now() }));
  await loadCatalog();
  expect(games).not.toHaveBeenCalled();
  expect(getCachedGame('outrun')).toBeDefined();
});

it('reports an error with no list when the first load fails', async () => {
  games.mockRejectedValue(new Error('offline'));
  await loadCatalog();
  expect(getCatalog().games).toBeNull();
  expect(getCatalog().error).toBe('offline');
});

it('ignores a corrupt saved list', async () => {
  getItem.mockResolvedValue('{not json');
  await loadCatalog();
  expect(getCatalog().games?.[0].slug).toBe('outrun');
});

it('finds a cached game by slug for the play screen', async () => {
  await loadCatalog();
  expect(getCachedGame('outrun')?.id).toBe('g1');
  expect(getCachedGame('missing')).toBeUndefined();
});

const pinball = game({ id: 'p1', slug: 'deep-space-pinball', core: 'custom', rom_path: 'pinball-by-arcade-champs-v1/index.html' });

it('labels our own web games as web and mobile (FR-112)', async () => {
  games.mockResolvedValue([pinball, game({ id: 'c1', slug: 'space-cadet', core: 'custom', rom_path: 'SpaceCadet/x.htm' })]);
  await loadCatalog();
  expect(getCatalog().games!.map((g) => g.platform)).toEqual(['Web & Mobile', 'Web']);
});

it('judges a saved list again, so an older version\'s "not playable" does not survive an update (FR-112)', async () => {
  const stale = { ...pinball, platform: 'Web', thumbnail: null, top: null, playable: false, unplayable: 'Custom (non-emulator) game' };
  getItem.mockResolvedValue(JSON.stringify({ games: [stale], fetchedAt: Date.now() }));
  await loadCatalog();
  expect(getCachedGame('deep-space-pinball')).toMatchObject({ playable: true, unplayable: null, platform: 'Web & Mobile' });
  expect(games).not.toHaveBeenCalled();
});
