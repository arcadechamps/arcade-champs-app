// Implements: FR-010 (landscape on entry, restored on exit), FR-112 (upright for our own games made for it), FR-011 (screen awake while mounted, released on exit).
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { lockAsync, OrientationLock, unlockAsync } from 'expo-screen-orientation';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import type { Orientation } from '@/lib/ownGames';

const WAKE_TAG = 'arcade-champs-play';

const report = (what: string) => (e: unknown) => console.warn(`[device-lock] ${what} failed:`, e);

/**
 * Holds the phone in the game's orientation (null: not known yet, so do not turn it) and keeps it awake while the play screen is mounted.
 * Web browsers refuse orientation locks and wake locks, and deactivating a wake lock that never
 * activated throws an uncaught error, so web is skipped. On a phone, a refused request is logged
 * and the session carries on (Art. X: failures are recorded, not silent).
 */
export function useDeviceLock(orientation: Orientation | null = 'landscape'): void {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    activateKeepAwakeAsync(WAKE_TAG).catch(report('keep awake on'));
    return () => {
      deactivateKeepAwake(WAKE_TAG).catch(report('keep awake off'));
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || !orientation) return;

    const lock = orientation === 'portrait' ? OrientationLock.PORTRAIT_UP : OrientationLock.LANDSCAPE;
    lockAsync(lock).catch(report(`${orientation} lock`));
    return () => {
      unlockAsync().catch(report('orientation unlock'));
    };
  }, [orientation]);
}
