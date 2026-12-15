// Implements: FR-001. Same Supabase project as the web app. AsyncStorage per ADR-005 (test build only).
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { getEnv } from './env';

let url = 'https://invalid.supabase.co';
let key = 'invalid';
/** Set when configuration is wrong; the root layout shows it instead of crashing at import time. */
export let configError: string | null = null;

try {
  const env = getEnv();
  url = env.supabaseUrl;
  key = env.supabaseAnonKey;
} catch (e) {
  configError = e instanceof Error ? e.message : String(e);
}

export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
