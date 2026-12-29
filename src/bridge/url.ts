// Implements: FR-014, FR-112. Mirrors how the website's GamePlayer builds the frame url (plan 2, finding 1).
import { ownGameFor } from '@/lib/ownGames';

export interface UrlConfig {
  playBaseUrl: string;
  supabaseUrl: string;
}

export interface GameUrlInput {
  slug: string;
  title: string;
  core: string;
  rom_path: string | null;
  bios?: string | null;
}

const ROM_BUCKET_PATH = '/storage/v1/object/public/game-roms';

export interface FrameOptions {
  /** false asks the frame to hide EmulatorJS's own virtual gamepad (Stage 2). Needs spec D8 on the web side. */
  virtualGamepad?: boolean;
}

export function buildFrameUrl(cfg: UrlConfig, game: GameUrlInput, opts: FrameOptions = {}): string {
  // FR-112: our own web games are whole pages on the play site; the website opens them the same way.
  if (ownGameFor(game)) return `${cfg.playBaseUrl}/${game.rom_path}`;
  if (game.core === 'custom') throw new Error('The custom (non-emulator) core is not supported in the frame player');
  if (!game.rom_path) throw new Error(`Game ${game.slug} has no rom path`);

  const isLocal = game.rom_path.startsWith('emulator/');
  const rom = isLocal ? `${cfg.playBaseUrl}/${game.rom_path}` : `${cfg.supabaseUrl}${ROM_BUCKET_PATH}/${game.rom_path}`;
  const fileName = game.rom_path.split('/').pop() || game.rom_path;

  const u = new URL(`${cfg.playBaseUrl}/game-frame.html`);
  u.searchParams.set('rom', rom);
  u.searchParams.set('core', game.core);
  u.searchParams.set('title', game.title);
  u.searchParams.set('fileName', fileName);
  if (game.bios) {
    u.searchParams.set('bios', /^https?:\/\//.test(game.bios) ? game.bios : `${cfg.playBaseUrl}/${game.bios}`);
  }
  if (opts.virtualGamepad === false) u.searchParams.set('vgamepad', '0');
  return u.toString();
}

export function buildHostedUrl(cfg: UrlConfig, slug: string, contestId?: string): string {
  const u = new URL(`${cfg.playBaseUrl}/m/play/${encodeURIComponent(slug)}`);
  if (contestId) u.searchParams.set('contest', contestId);
  return u.toString();
}

export function buildPlayUrl(mode: 'frame' | 'hosted', cfg: UrlConfig, game: GameUrlInput, contestId?: string, opts: FrameOptions = {}): string {
  return mode === 'frame' ? buildFrameUrl(cfg, game, opts) : buildHostedUrl(cfg, game.slug, contestId);
}

export function projectRefFromUrl(supabaseUrl: string): string {
  const host = new URL(supabaseUrl).hostname;
  const m = /^([a-z0-9-]+)\.supabase\.co$/.exec(host);
  if (!m) throw new Error('Not a supabase.co url');
  return m[1];
}
