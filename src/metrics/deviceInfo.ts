// Implements: FR-052, FR-053. Reads only device facts; never account data (Art. VII.4).
import * as Battery from 'expo-battery';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type { SessionLog } from './sessionLog';

export function readDevice(): SessionLog['device'] {
  return {
    model: Device.modelName ?? Device.modelId ?? 'unknown',
    osName: Device.osName ?? 'unknown',
    osVersion: Device.osVersion ?? 'unknown',
    totalMemory: Device.totalMemory ?? null,
    appVersion: Constants.expoConfig?.version ?? 'unknown',
    sdk: String(Constants.expoConfig?.sdkVersion ?? 'unknown'),
  };
}

export interface BatteryReading {
  level: number | null;
  charging: boolean;
  powerSaver: boolean;
}

export async function readBattery(): Promise<BatteryReading> {
  try {
    const [level, state, powerSaver] = await Promise.all([
      Battery.getBatteryLevelAsync(),
      Battery.getBatteryStateAsync(),
      Battery.isLowPowerModeEnabledAsync(),
    ]);
    return {
      level: level >= 0 ? level : null,
      charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
      powerSaver,
    };
  } catch {
    return { level: null, charging: false, powerSaver: false };
  }
}
