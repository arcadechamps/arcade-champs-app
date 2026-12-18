// Traces to: FR-024 (amended 18 Dec 2026: no choice step; the session starts on arrival with Stage 1 and sampling on),
// FR-010 (play screen), NFR-009 (screen test).
import { render, screen, waitFor } from '@testing-library/react-native';
import PlayScreen from '@/app/play/[slug]';

const mockStart = jest.fn();
const mockPlay = {
  phase: 'setup',
  options: { stage: 1, metricsOn: true },
  setOptions: jest.fn(),
  start: mockStart,
  exit: jest.fn(),
  url: null,
  runKey: 0,
  error: null,
  result: null,
  remaining: 900,
  liveFps: null,
  scored: false,
};
const mockGame = { id: 'g1', slug: 'contra', title: 'Contra', core: 'nes', keymapping: null };

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ slug: 'contra' }),
}));

jest.mock('@/lib/catalogStore', () => ({ getCachedGame: () => mockGame }));
jest.mock('@/lib/games', () => ({ fetchGame: jest.fn() }));
jest.mock('@/lib/playable', () => ({ unplayableReason: () => null }));
jest.mock('@/lib/env', () => ({
  getEnv: () => ({ playMode: 'frame', sessionSeconds: 900, playBaseUrl: 'https://example.test' }),
}));
jest.mock('@/play/usePlaySession', () => ({ usePlaySession: () => mockPlay }));
jest.mock('@/play/useDeviceLock', () => ({ useDeviceLock: () => undefined }));
jest.mock('@/controls/keymap', () => ({ resolveKeymap: () => ({}), systemForCore: () => 'nes' }));
jest.mock('@/controls/ControlsOverlay', () => ({ ControlsOverlay: () => null }));
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('@/metrics/saveLog', () => ({ shareLog: jest.fn() }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

beforeEach(() => jest.clearAllMocks());

describe('play flow without a setup step', () => {
  it('starts the session on arrival and shows no controls or metrics choice', async () => {
    await render(<PlayScreen />);
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Start session')).toBeNull();
    expect(screen.queryByText('Controls')).toBeNull();
    expect(screen.queryByText(/Stage 2/)).toBeNull();
  });

  it('starts the session once, even when the screen re-renders', async () => {
    const { rerender } = await render(<PlayScreen />);
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
    await rerender(<PlayScreen />);
    expect(mockStart).toHaveBeenCalledTimes(1);
  });
});
