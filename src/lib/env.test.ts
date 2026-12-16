// Traces to: FR-003, FR-016, spec section 10 (configuration), plan section 10
import { parseEnv } from './env';

const base = {
  EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
  EXPO_PUBLIC_PLAY_BASE_URL: 'https://play.example.com/',
};

describe('parseEnv', () => {
  it('applies defaults', () => {
    const env = parseEnv(base);
    expect(env.playMode).toBe('frame');
    expect(env.sessionSeconds).toBe(900);
    expect(env.testGameSlugs).toEqual([]);
    expect(env.testContestId).toBeUndefined();
    expect(env.scoreReaderUrl).toBeUndefined();
  });

  it('removes a trailing slash from base urls', () => {
    const env = parseEnv({ ...base, EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co/' });
    expect(env.playBaseUrl).toBe('https://play.example.com');
    expect(env.supabaseUrl).toBe('https://abc.supabase.co');
  });

  it('splits and trims the game slug list and drops empties', () => {
    const env = parseEnv({ ...base, EXPO_PUBLIC_TEST_GAME_SLUGS: ' tetris, outrun ,,metal-slug ' });
    expect(env.testGameSlugs).toEqual(['tetris', 'outrun', 'metal-slug']);
  });

  it('treats empty strings as unset', () => {
    const env = parseEnv({ ...base, EXPO_PUBLIC_TEST_CONTEST_ID: '', EXPO_PUBLIC_SCORE_READER_URL: '' });
    expect(env.testContestId).toBeUndefined();
    expect(env.scoreReaderUrl).toBeUndefined();
  });

  it('accepts hosted mode and a numeric duration', () => {
    const env = parseEnv({ ...base, EXPO_PUBLIC_PLAY_MODE: 'hosted', EXPO_PUBLIC_SESSION_SECONDS: '60' });
    expect(env.playMode).toBe('hosted');
    expect(env.sessionSeconds).toBe(60);
  });

  it('rejects an unknown play mode', () => {
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_PLAY_MODE: 'native' })).toThrow();
  });

  it('rejects a missing supabase url or key', () => {
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_SUPABASE_URL: undefined })).toThrow(/SUPABASE_URL/);
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_SUPABASE_ANON_KEY: '' })).toThrow(/SUPABASE_ANON_KEY/);
  });

  it('rejects a non-positive or non-numeric duration', () => {
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_SESSION_SECONDS: '0' })).toThrow();
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_SESSION_SECONDS: 'abc' })).toThrow();
  });

  it('rejects an http base url that is not https (except localhost)', () => {
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_PLAY_BASE_URL: 'http://play.example.com' })).toThrow();
    expect(() => parseEnv({ ...base, EXPO_PUBLIC_PLAY_BASE_URL: 'http://localhost:3000' })).not.toThrow();
  });
});

describe("getEnv", () => {
  it("reads EXPO_PUBLIC_* from process.env once and caches the result", () => {
    const saved = { ...process.env };
    Object.assign(process.env, {
      EXPO_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
      EXPO_PUBLIC_SUPABASE_ANON_KEY: "k",
      EXPO_PUBLIC_PLAY_BASE_URL: "https://play.example.com",
      EXPO_PUBLIC_TEST_GAME_SLUGS: "tetris",
    });
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getEnv } = require("./env");
      const a = getEnv();
      expect(a.testGameSlugs).toEqual(["tetris"]);
      expect(getEnv()).toBe(a);
    });
    process.env = saved;
  });
});
