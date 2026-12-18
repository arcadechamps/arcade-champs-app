// Implements: FR-079 (freshness), FR-080 (thumbnail URL), FR-081 (top score per game), FR-073 (platform chips). Pure.

export const THUMBNAIL_BUCKET = 'game-thumbnails';

export interface TopScore {
  name: string;
  score: number;
}

export interface LeaderboardRow {
  game_id: string | null;
  best_score: number | null;
  display_name: string | null;
  username: string | null;
}

/** Server-resized thumbnail URL from the website's public bucket (FR-080). Null when the game has no image. */
export function thumbnailUrl(
  supabaseUrl: string,
  path: string | null | undefined,
  size: { width: number; height: number },
): string | null {
  const p = path?.trim();
  if (!p) return null;
  if (/^https:\/\//i.test(p)) return p;
  const encoded = p
    .replace(/^\/+/, '')
    .split('/')
    .map(encodeURIComponent)
    .join('/');
  return (
    `${supabaseUrl}/storage/v1/render/image/public/${THUMBNAIL_BUCKET}/${encoded}` +
    `?width=${size.width}&height=${size.height}&resize=cover&quality=70`
  );
}

/** Highest score per game, with the player's public name (FR-081). */
export function topScoresByGame(rows: LeaderboardRow[]): Record<string, TopScore> {
  const out: Record<string, TopScore> = {};
  for (const r of rows) {
    if (!r.game_id || typeof r.best_score !== 'number') continue;
    const current = out[r.game_id];
    if (!current || r.best_score > current.score) {
      out[r.game_id] = { name: r.display_name?.trim() || r.username?.trim() || 'Player', score: r.best_score };
    }
  }
  return out;
}

/** Short platform label from the emulator core name. The games table has no genre, so this drives the filter chips. */
export function platformFor(core: string): string {
  const c = core.toLowerCase();
  if (c === 'custom') return 'Web';
  if (c === 'fceumm' || c === 'nestopia' || c === 'nes') return 'NES';
  if (c === 'segamd' || c.startsWith('genesis') || c === 'picodrive') return 'Genesis';
  if (c.startsWith('snes')) return 'SNES';
  if (c.startsWith('mame') || c === 'fbneo' || c === 'fbalpha' || c === 'arcade') return 'Arcade';
  if (c === 'psx' || c.includes('psx') || c === 'pcsx_rearmed') return 'PS1';
  return core.toUpperCase();
}

/** True while data fetched at `fetchedAt` is younger than `maxAgeMs` (FR-079). */
export function isFresh(fetchedAt: number | null, now: number, maxAgeMs: number): boolean {
  return fetchedAt !== null && now - fetchedAt < maxAgeMs;
}

/** 6700 -> "6,700". Done by hand because Hermes builds may lack full Intl. */
export function formatScore(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
