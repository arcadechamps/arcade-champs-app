// Implements: FR-005, FR-112. Pure: decides whether a game from the `games` table can run in the frame player.
import { ownGameFor } from './ownGames';

export interface PlayableInput {
  core: string;
  rom_path: string | null;
}

/** Returns why a game cannot be played in the app, or null when it can. */
export function unplayableReason(game: PlayableInput): string | null {
  if (ownGameFor(game)) return null;
  if (game.core === 'custom') return 'Custom (non-emulator) game';
  if (!game.rom_path || game.rom_path.trim() === '') return 'No ROM file uploaded';
  return null;
}
