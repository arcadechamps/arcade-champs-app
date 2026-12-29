import { unplayableReason } from './playable';

describe('unplayableReason (FR-005)', () => {
  it('returns null for an emulator game with a rom', () => {
    expect(unplayableReason({ core: 'fceumm', rom_path: 'contra.nes' })).toBeNull();
  });

  it('flags a game with no rom file', () => {
    expect(unplayableReason({ core: 'fceumm', rom_path: null })).toBe('No ROM file uploaded');
  });

  it('flags a blank rom path', () => {
    expect(unplayableReason({ core: 'snes9x', rom_path: '   ' })).toBe('No ROM file uploaded');
  });

  it('plays our own web games, which use the custom core (FR-112)', () => {
    expect(unplayableReason({ core: 'custom', rom_path: 'pinball-by-arcade-champs-v1/index.html' })).toBeNull();
  });

  it('flags any other custom game even when a rom path exists', () => {
    expect(unplayableReason({ core: 'custom', rom_path: 'SpaceCadet/x.htm' })).toBe('Custom (non-emulator) game');
  });
});
