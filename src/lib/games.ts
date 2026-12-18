// Implements: FR-003, FR-080, FR-081. Reads the same `games` table and public leaderboard function as the website.
import type { LeaderboardRow } from './catalog';
import { supabase } from './supabase';
import { getEnv } from './env';

export interface Game {
  id: string;
  slug: string;
  title: string;
  core: string;
  rom_path: string | null;
  keymapping: unknown;
  description: string | null;
  thumbnail_path: string | null;
}

const GAME_COLUMNS = 'id, slug, title, core, rom_path, keymapping, description, thumbnail_path';

export async function fetchTestGames(): Promise<Game[]> {
  const { testGameSlugs } = getEnv();
  let q = supabase
    .from('games')
    .select(GAME_COLUMNS)
    .eq('is_active', true)
    .order('title');
  if (testGameSlugs.length) q = q.in('slug', testGameSlugs);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Game[];
}

export async function fetchGame(slug: string): Promise<Game | null> {
  const { data, error } = await supabase
    .from('games')
    .select(GAME_COLUMNS)
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Game | null) ?? null;
}

/** Public, read-only top scores (FR-081). Display names only; the function returns no emails. */
export async function fetchLeaderboardRows(limit = 200): Promise<LeaderboardRow[]> {
  const { data, error } = await supabase.rpc('get_global_leaderboard', { _limit: limit, _offset: 0 });
  if (error) throw new Error(error.message);
  return (data ?? []) as LeaderboardRow[];
}

/** Bios files are not stored in the games table; the website keeps them in a local config (games-config.ts). */
const BIOS_BY_SLUG: Record<string, string> = {
  'metal-slug': 'emulator/mame/neogeo.zip',
  'ultimate-mk-3': 'bios/sega.zip',
  'metal-slug-x': 'bios/ps1.zip',
};

export const biosFor = (slug: string): string | undefined => BIOS_BY_SLUG[slug];

/** Native frame rate used to scale the frame mark (spec PM-1). MAME and NES/MD run at ~60. */
export const nativeFpsFor = (_core: string): number => 60;
