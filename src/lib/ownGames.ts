// Implements: FR-112. Pure: our own web games (the `custom` core) that are known to work in the app.
// A custom game must be listed here to open: it has to speak the website's player messages
// (emulator_game_start, emulator_screenshot, CAPTURE_SCREENSHOT, END_SESSION_PAUSE), have touch controls,
// and be a game we own. Anything else stays "not playable" (FR-005).

export type Orientation = 'landscape' | 'portrait';

export interface OwnGame {
  orientation: Orientation;
}

/** Matched against the whole `rom_path`, so a look-alike path or another folder never opens. */
const OWN_GAMES: { path: RegExp; game: OwnGame }[] = [
  { path: /^pinball-by-arcade-champs-v\d+\/index\.html$/, game: { orientation: 'portrait' } },
];

/** The settings of one of our own web games, or null for every other game. */
export function ownGameFor(game: { core: string; rom_path: string | null }): OwnGame | null {
  if (game.core !== 'custom' || !game.rom_path) return null;
  const path = game.rom_path;
  return OWN_GAMES.find((o) => o.path.test(path))?.game ?? null;
}
