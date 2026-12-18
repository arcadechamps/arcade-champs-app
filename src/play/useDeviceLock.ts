// Implements: FR-010 (landscape on entry, restored on exit), FR-011 (screen awake while mounted, released on exit).
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { lockAsync, OrientationLock, unlockAsync } from 'expo-screen-orientation';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const WAKE_TAG = 'arcade-champs-play';

/**
 * Holds the phone in landscape and keeps it awake while the play screen is mounted.
 * Web browsers refuse orientation locks and wake locks, and deactivating a wake lock that never
 * activated throws an uncaught error, so web is skipped. On a phone, a refused request is logged
 * and the session carries on (Art. X: failures are recorded, not silent).
 */
export function useDeviceLock(): void {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const report = (what: string) => (e: unknown) => console.warn(`[device-lock] ${what} failed:`, e);

    activateKeepAwakeAsync(WAKE_TAG).catch(report('keep awake on'));
    lockAsync(OrientationLock.LANDSCAPE).catch(report('landscape lock'));

    return () => {
      deactivateKeepAwake(WAKE_TAG).catch(report('keep awake off'));
      unlockAsync().catch(report('orientation unlock'));
    };
  }, []);
}
