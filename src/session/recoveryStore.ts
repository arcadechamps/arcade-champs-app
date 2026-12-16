// Implements: FR-054. Keeps one "session in progress" marker so a killed app can still leave a log.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveLog } from '@/metrics/saveLog';
import { buildRecoveredLog, parseMarker, type ActiveMarker } from './recovery';

const KEY = 'ac.activeSession';

export const writeMarker = (m: ActiveMarker) => AsyncStorage.setItem(KEY, JSON.stringify(m));
export const clearMarker = () => AsyncStorage.removeItem(KEY);

/** Call once at app start. Returns the file name of a recovered log, or null. */
export async function recoverInterruptedSession(): Promise<string | null> {
  const marker = parseMarker(await AsyncStorage.getItem(KEY));
  await AsyncStorage.removeItem(KEY);
  if (!marker) return null;
  return saveLog(buildRecoveredLog(marker, Date.now())).name;
}
