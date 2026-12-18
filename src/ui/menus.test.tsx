// Traces to: NFR-009 (screen tests), FR-072, FR-073, FR-079 (shared catalogue), FR-080, FR-081, FR-005, FR-074 (no contest or prize copy).
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { CatalogGame, CatalogState } from '@/lib/catalogStore';
import { findForbiddenWords } from '@/ui/copyGuard';
import Dashboard from '@/app/dashboard';
import FreePlay from '@/app/free-play';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (p: object) => <View {...p} /> };
});
jest.mock('@/lib/env', () => ({ getEnv: () => ({ testGameSlugs: [] }) }));
jest.mock('@/session/recoveryStore', () => ({ recoverInterruptedSession: jest.fn().mockResolvedValue(null) }));

const mockRefresh = jest.fn();
let mockCatalog: CatalogState;
jest.mock('@/lib/catalogStore', () => ({ useCatalog: () => ({ ...mockCatalog, refresh: mockRefresh }) }));

const g = (over: Partial<CatalogGame>): CatalogGame => ({
  id: over.slug ?? 'x',
  slug: 'x',
  title: 'X',
  core: 'segaMD',
  rom_path: 'x.zip',
  keymapping: null,
  description: 'A game',
  thumbnail_path: 'x.webp',
  platform: 'Genesis',
  thumbnail: 'https://abc.supabase.co/x.webp',
  top: null,
  playable: true,
  unplayable: null,
  ...over,
});

const GAMES = [
  g({ slug: 'outrun', title: 'OutRun', description: 'Classic racer' }),
  g({ slug: 'dk', title: 'Donkey Kong Classics', platform: 'NES', top: { name: 'nosferatu668', score: 6700 } }),
  g({ slug: 'pinball', title: 'Space Cadet', platform: 'Web', playable: false, unplayable: 'Custom (non-emulator) game' }),
];

type Node = { children?: (Node | string)[] | null } | string | null;
const collect = (n: Node | Node[]): string[] =>
  Array.isArray(n) ? n.flatMap(collect) : !n ? [] : typeof n === 'string' ? [n] : collect((n.children ?? []) as Node[]);
const allText = () => collect(screen.toJSON() as Node).join(' ');

beforeEach(() => {
  jest.clearAllMocks();
  mockCatalog = { games: GAMES, fetchedAt: 1, loading: false, error: null };
});

describe('dashboard', () => {
  it('shows the hero, stats from the shared catalogue and the top-scoring game as featured', async () => {
    await render(<Dashboard />);
    expect(screen.getByText(/Arcade Games/)).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy(); // playable games only
    expect(screen.getAllByText(/6,700/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Donkey Kong Classics').length).toBeGreaterThan(0);
  });

  it('opens a game from the popular carousel', async () => {
    await render(<Dashboard />);
    await fireEvent.press(screen.getByLabelText('Play OutRun'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/play/[slug]', params: { slug: 'outrun' } });
  });

  it('shows no prize, money or contest-entry copy', async () => {
    await render(<Dashboard />);
    expect(allText()).toContain('Popular Free Play');
    expect(findForbiddenWords(allText())).toEqual([]);
  });

  it('offers a retry when the first load fails', async () => {
    mockCatalog = { games: null, fetchedAt: null, loading: false, error: 'offline' };
    await render(<Dashboard />);
    await fireEvent.press(screen.getByText('Retry'));
    expect(mockRefresh).toHaveBeenCalled();
  });
});

describe('free play', () => {
  it('lists every game with its top score and a Free Play button for playable ones', async () => {
    await render(<FreePlay />);
    expect(screen.getByText('Browse Free Games')).toBeTruthy();
    expect(screen.getByText('OutRun')).toBeTruthy();
    expect(screen.getByText('nosferatu668')).toBeTruthy();
    expect(screen.getByText(/Not playable in the app: Custom/)).toBeTruthy();
    expect(screen.getAllByText('Free Play').length).toBeGreaterThanOrEqual(2);
  });

  it('filters by platform chip and by search', async () => {
    await render(<FreePlay />);
    await fireEvent.press(screen.getByRole('button', { name: 'NES' }));
    expect(screen.queryByText('OutRun')).toBeNull();
    expect(screen.getByText('Donkey Kong Classics')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'All Games' }));
    await fireEvent.changeText(screen.getByLabelText('Search games'), 'out');
    expect(screen.getByText('OutRun')).toBeTruthy();
    expect(screen.queryByText('Donkey Kong Classics')).toBeNull();
  });

  it('starts a practice session from a card', async () => {
    await render(<FreePlay />);
    await fireEvent.changeText(screen.getByLabelText('Search games'), 'outrun');
    await fireEvent.press(screen.getByRole('button', { name: 'Free Play' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/play/[slug]', params: { slug: 'outrun' } });
  });

  it('shows no prize or money copy', async () => {
    await render(<FreePlay />);
    expect(findForbiddenWords(allText())).toEqual([]);
  });
});
