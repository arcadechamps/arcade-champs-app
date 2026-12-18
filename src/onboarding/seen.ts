// Implements: FR-076 (onboarding shows on first launch only, flag kept on the device), FR-071 (splash routing).
import AsyncStorage from '@react-native-async-storage/async-storage';

export const SEEN_KEY = 'onboarding.seen.v1';
export const SEEN_VALUE = '1';

/** Pure: where the splash goes next, given the stored flag. */
export function nextAfterSplash(stored: string | null): '/onboarding' | '/dashboard' {
  return stored === SEEN_VALUE ? '/dashboard' : '/onboarding';
}

/** Returns the stored flag, or null if it is missing or storage fails. Never throws. */
export async function readOnboardingSeen(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

/** Records that onboarding was seen. A failed write is ignored: the worst case is showing it again. */
export async function markOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(SEEN_KEY, SEEN_VALUE);
  } catch {
    // Ignored on purpose (FR-076): the app must not crash on storage failure.
  }
}
