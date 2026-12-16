// Implements: spec section 10 / plan section 10 (configuration). Publishable values only (Art. VII.1).
import { z } from 'zod';

export type PlayMode = 'frame' | 'hosted';

export interface AppEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  playBaseUrl: string;
  playMode: PlayMode;
  testContestId?: string;
  testGameSlugs: string[];
  scoreReaderUrl?: string;
  sessionSeconds: number;
}

type Raw = Record<string, string | undefined>;

const blankToUndefined = (v: string | undefined) => (v === undefined || v.trim() === '' ? undefined : v.trim());
const stripSlash = (v: string) => v.replace(/\/+$/, '');

const secureUrl = (name: string) =>
  z
    .string({ error: `${name} is required` })
    .min(1, `${name} is required`)
    .transform(stripSlash)
    .refine((v) => /^https:\/\//.test(v) || /^http:\/\/localhost(:\d+)?(\/|$)/.test(v), `${name} must be https (or http://localhost)`);

const Schema = z.object({
  EXPO_PUBLIC_SUPABASE_URL: secureUrl('EXPO_PUBLIC_SUPABASE_URL'),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: z
    .string({ error: 'EXPO_PUBLIC_SUPABASE_ANON_KEY is required' })
    .min(1, 'EXPO_PUBLIC_SUPABASE_ANON_KEY is required'),
  EXPO_PUBLIC_PLAY_BASE_URL: secureUrl('EXPO_PUBLIC_PLAY_BASE_URL'),
  EXPO_PUBLIC_PLAY_MODE: z.enum(['frame', 'hosted']).default('frame'),
  EXPO_PUBLIC_TEST_CONTEST_ID: z.string().optional(),
  EXPO_PUBLIC_TEST_GAME_SLUGS: z.string().optional(),
  EXPO_PUBLIC_SCORE_READER_URL: z.string().optional(),
  EXPO_PUBLIC_SESSION_SECONDS: z
    .string()
    .default('900')
    .refine((v) => /^\d+$/.test(v) && Number(v) > 0, 'EXPO_PUBLIC_SESSION_SECONDS must be a positive whole number'),
});

export function parseEnv(raw: Raw): AppEnv {
  const cleaned: Raw = {};
  for (const [k, v] of Object.entries(raw)) cleaned[k] = k === 'EXPO_PUBLIC_SUPABASE_ANON_KEY' ? v : blankToUndefined(v);
  const parsed = Schema.safeParse(cleaned);
  if (!parsed.success) {
    throw new Error('Invalid configuration: ' + parsed.error.issues.map((i) => i.message || i.path.join('.')).join('; '));
  }
  const e = parsed.data;
  return {
    supabaseUrl: e.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: e.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    playBaseUrl: e.EXPO_PUBLIC_PLAY_BASE_URL,
    playMode: e.EXPO_PUBLIC_PLAY_MODE,
    testContestId: e.EXPO_PUBLIC_TEST_CONTEST_ID,
    testGameSlugs: (e.EXPO_PUBLIC_TEST_GAME_SLUGS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    scoreReaderUrl: e.EXPO_PUBLIC_SCORE_READER_URL,
    sessionSeconds: Number(e.EXPO_PUBLIC_SESSION_SECONDS),
  };
}

let cached: AppEnv | null = null;

/** Expo only inlines literal `process.env.EXPO_PUBLIC_*` references, so each is spelled out. */
export function getEnv(): AppEnv {
  if (!cached) {
    cached = parseEnv({
      EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      EXPO_PUBLIC_PLAY_BASE_URL: process.env.EXPO_PUBLIC_PLAY_BASE_URL,
      EXPO_PUBLIC_PLAY_MODE: process.env.EXPO_PUBLIC_PLAY_MODE,
      EXPO_PUBLIC_TEST_CONTEST_ID: process.env.EXPO_PUBLIC_TEST_CONTEST_ID,
      EXPO_PUBLIC_TEST_GAME_SLUGS: process.env.EXPO_PUBLIC_TEST_GAME_SLUGS,
      EXPO_PUBLIC_SCORE_READER_URL: process.env.EXPO_PUBLIC_SCORE_READER_URL,
      EXPO_PUBLIC_SESSION_SECONDS: process.env.EXPO_PUBLIC_SESSION_SECONDS,
    });
  }
  return cached;
}
