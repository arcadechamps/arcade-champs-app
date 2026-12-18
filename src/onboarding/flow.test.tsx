// Traces to: FR-071 (splash routing), FR-076 (onboarding once, skippable), FR-072 (dashboard after onboarding), NFR-009 (screen tests).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import Onboarding from '@/app/onboarding';
import Splash from '@/app/index';
import { loadCatalog } from '@/lib/catalogStore';
import { SEEN_KEY, SEEN_VALUE } from './seen';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

jest.mock('@/lib/catalogStore', () => ({ loadCatalog: jest.fn() }));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;
const replace = router.replace as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  setItem.mockResolvedValue(undefined);
  (loadCatalog as jest.Mock).mockResolvedValue(undefined);
});

describe('splash', () => {
  jest.setTimeout(15000);
  it('starts the shared game load and sends a first launch to onboarding', async () => {
    getItem.mockResolvedValue(null);
    await render(<Splash />);
    expect(loadCatalog).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/onboarding'), { timeout: 6000 });
  });

  it('sends a returning player straight to the dashboard', async () => {
    getItem.mockResolvedValue(SEEN_VALUE);
    await render(<Splash />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'), { timeout: 6000 });
  });

  it('still moves on when the game load never answers', async () => {
    getItem.mockResolvedValue(SEEN_VALUE);
    (loadCatalog as jest.Mock).mockReturnValue(new Promise(() => undefined));
    await render(<Splash />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'), { timeout: 6000 });
  });

  it('shows the logo and the name', async () => {
    await render(<Splash />);
    expect(screen.getByLabelText('Arcade Champs logo')).toBeTruthy();
    expect(screen.getByText('Arcade Champs')).toBeTruthy();
  });
});

describe('onboarding', () => {
  it('walks through three steps with Next, then starts playing', async () => {
    await render(<Onboarding />);
    expect(screen.getByText('01 / 03')).toBeTruthy();
    await fireEvent.press(screen.getByText('Next'));
    expect(screen.getByText('02 / 03')).toBeTruthy();
    await fireEvent.press(screen.getByText('Next'));
    expect(screen.getByText('03 / 03')).toBeTruthy();
    await fireEvent.press(screen.getByText('Start Playing'));
    await waitFor(() => expect(setItem).toHaveBeenCalledWith(SEEN_KEY, SEEN_VALUE));
    expect(replace).toHaveBeenCalledWith('/dashboard');
  });

  it('Skip marks onboarding seen and goes to the dashboard', async () => {
    await render(<Onboarding />);
    await fireEvent.press(screen.getByText('Skip'));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'));
    expect(setItem).toHaveBeenCalledWith(SEEN_KEY, SEEN_VALUE);
  });

  it('still reaches the dashboard when storage fails', async () => {
    setItem.mockRejectedValue(new Error('full'));
    await render(<Onboarding />);
    await fireEvent.press(screen.getByText('Skip'));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'));
  });
});
