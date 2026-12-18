// Traces to: FR-076 (onboarding on first launch only, stored on the device), FR-071 (splash routing)
import AsyncStorage from '@react-native-async-storage/async-storage';
import { markOnboardingSeen, nextAfterSplash, readOnboardingSeen, SEEN_KEY, SEEN_VALUE } from './seen';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;

describe('nextAfterSplash', () => {
  it('sends a first launch to onboarding', () => {
    expect(nextAfterSplash(null)).toBe('/onboarding');
  });

  it('sends a player who has seen onboarding to the dashboard', () => {
    expect(nextAfterSplash(SEEN_VALUE)).toBe('/dashboard');
  });

  it('treats any other stored value as not seen', () => {
    expect(nextAfterSplash('yes?')).toBe('/onboarding');
  });
});

describe('onboarding storage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the seen flag under its key', async () => {
    getItem.mockResolvedValue(SEEN_VALUE);
    await expect(readOnboardingSeen()).resolves.toBe(SEEN_VALUE);
    expect(getItem).toHaveBeenCalledWith(SEEN_KEY);
  });

  it('returns null when storage throws, so onboarding shows again instead of crashing', async () => {
    getItem.mockRejectedValue(new Error('disk gone'));
    await expect(readOnboardingSeen()).resolves.toBeNull();
  });

  it('writes the seen flag', async () => {
    setItem.mockResolvedValue(undefined);
    await markOnboardingSeen();
    expect(setItem).toHaveBeenCalledWith(SEEN_KEY, SEEN_VALUE);
  });

  it('does not throw when the write fails', async () => {
    setItem.mockRejectedValue(new Error('full'));
    await expect(markOnboardingSeen()).resolves.toBeUndefined();
  });
});
