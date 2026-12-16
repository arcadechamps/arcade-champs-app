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

  it('flags the custom core even when a rom path exists', () => {
    expect(unplayableReason({ core: 'custom', rom_path: 'SpaceCadet/x.htm' })).toBe('Custom (non-emulator) game');
  });
});
