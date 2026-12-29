// Traces to: FR-010 (landscape on entry, restored on exit), FR-011 (screen awake while mounted, released on exit).
// Web is not a play target: the lock and the wake lock are skipped there, so no uncaught keep-awake or orientation errors.
import { renderHook } from '@testing-library/react-native';
import * as KeepAwake from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Platform } from 'react-native';
import { useDeviceLock } from './useDeviceLock';

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(),
  deactivateKeepAwake: jest.fn(),
}));

jest.mock('expo-screen-orientation', () => ({
  lockAsync: jest.fn(),
  unlockAsync: jest.fn(),
  OrientationLock: { LANDSCAPE: 'LANDSCAPE', PORTRAIT_UP: 'PORTRAIT_UP' },
}));

const activate = KeepAwake.activateKeepAwakeAsync as jest.Mock;
const deactivate = KeepAwake.deactivateKeepAwake as jest.Mock;
const lock = ScreenOrientation.lockAsync as jest.Mock;
const unlock = ScreenOrientation.unlockAsync as jest.Mock;

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  jest.clearAllMocks();
  activate.mockResolvedValue(undefined);
  deactivate.mockResolvedValue(undefined);
  lock.mockResolvedValue(undefined);
  unlock.mockResolvedValue(undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('useDeviceLock on a phone', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));

  it('keeps the screen awake and locks landscape on entry (FR-010, FR-011)', async () => {
    await renderHook(() => useDeviceLock());
    await flush();
    expect(activate).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledWith('LANDSCAPE');
  });

  it('locks upright for a game made for it (FR-112)', async () => {
    await renderHook(() => useDeviceLock('portrait'));
    await flush();
    expect(lock).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledWith('PORTRAIT_UP');
  });

  it('waits for the game before it turns the phone, but stays awake', async () => {
    await renderHook(() => useDeviceLock(null));
    await flush();
    expect(lock).not.toHaveBeenCalled();
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('releases the wake lock and restores orientation on exit (FR-010, FR-011)', async () => {
    const { unmount } = await renderHook(() => useDeviceLock());
    await flush();
    await unmount();
    await flush();
    expect(deactivate).toHaveBeenCalledWith(activate.mock.calls[0][0]);
    expect(unlock).toHaveBeenCalledTimes(1);
  });

  it('does not throw when the orientation lock is refused, and says so in the log', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    lock.mockRejectedValue(new Error('refused'));
    await renderHook(() => useDeviceLock());
    await flush();
    expect(warn).toHaveBeenCalled();
  });

  it('does not throw when the wake lock release fails on exit', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    deactivate.mockRejectedValue(new Error('tag invalid'));
    const { unmount } = await renderHook(() => useDeviceLock());
    await flush();
    await expect(unmount()).resolves.toBeUndefined();
    await flush();
    expect(warn).toHaveBeenCalled();
  });
});

describe('useDeviceLock on web', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'));

  it('does not touch keep-awake or orientation at all', async () => {
    const { unmount } = await renderHook(() => useDeviceLock());
    await flush();
    await unmount();
    await flush();
    expect(activate).not.toHaveBeenCalled();
    expect(deactivate).not.toHaveBeenCalled();
    expect(lock).not.toHaveBeenCalled();
    expect(unlock).not.toHaveBeenCalled();
  });
});
