// Traces to: FR-112
import { ownGameFor } from './ownGames';

describe('ownGameFor (FR-112)', () => {
  it('knows our pinball, upright, in any version', () => {
    expect(ownGameFor({ core: 'custom', rom_path: 'pinball-by-arcade-champs-v1/index.html' })).toEqual({ orientation: 'portrait' });
    expect(ownGameFor({ core: 'custom', rom_path: 'pinball-by-arcade-champs-v12/index.html' })).not.toBeNull();
  });

  it.each([
    ['another custom game', 'SpaceCadet/3DPinballSpaceCadet.htm'],
    ['a look-alike folder', 'x/pinball-by-arcade-champs-v1/index.html'],
    ['a full address', 'https://evil.example/pinball-by-arcade-champs-v1/index.html'],
    ['a path that climbs out', 'pinball-by-arcade-champs-v1/../index.html'],
    ['no path', null],
  ])('refuses %s', (_name, rom_path) => {
    expect(ownGameFor({ core: 'custom', rom_path })).toBeNull();
  });

  it('refuses the same path on an emulator core', () => {
    expect(ownGameFor({ core: 'fceumm', rom_path: 'pinball-by-arcade-champs-v1/index.html' })).toBeNull();
  });
});
