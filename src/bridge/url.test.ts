// Traces to: FR-014, plan 2 (finding 1), plan 3.1
import { buildFrameUrl, buildHostedUrl, buildPlayUrl, projectRefFromUrl } from './url';

const cfg = { playBaseUrl: 'https://play.example.com', supabaseUrl: 'https://abcd1234.supabase.co' };
const game = (over: Record<string, unknown> = {}) => ({
  slug: 'outrun',
  title: 'Outrun',
  core: 'mame2003_plus',
  rom_path: 'emulator/mame/outrun.zip',
  ...over,
});

describe('buildFrameUrl', () => {
  it('uses the site-relative rom for local roms', () => {
    const u = new URL(buildFrameUrl(cfg, game()));
    expect(u.origin).toBe('https://play.example.com');
    expect(u.pathname).toBe('/game-frame.html');
    expect(u.searchParams.get('rom')).toBe('https://play.example.com/emulator/mame/outrun.zip');
    expect(u.searchParams.get('core')).toBe('mame2003_plus');
    expect(u.searchParams.get('title')).toBe('Outrun');
    expect(u.searchParams.get('fileName')).toBe('outrun.zip');
  });

  it('uses the supabase storage url for remote roms', () => {
    const u = new URL(buildFrameUrl(cfg, game({ rom_path: 'roms/tetris.nes', core: 'fceumm' })));
    expect(u.searchParams.get('rom')).toBe(
      'https://abcd1234.supabase.co/storage/v1/object/public/game-roms/roms/tetris.nes',
    );
    expect(u.searchParams.get('fileName')).toBe('tetris.nes');
  });

  it('encodes titles with special characters', () => {
    const u = new URL(buildFrameUrl(cfg, game({ title: 'Ms Pacman & Co #1' })));
    expect(u.searchParams.get('title')).toBe('Ms Pacman & Co #1');
  });

  it('adds a bios, resolving local bios paths against the play site', () => {
    const local = new URL(buildFrameUrl(cfg, game({ bios: 'emulator/mame/neogeo.zip' })));
    expect(local.searchParams.get('bios')).toBe('https://play.example.com/emulator/mame/neogeo.zip');
    const abs = new URL(buildFrameUrl(cfg, game({ bios: 'https://cdn.example.com/b.zip' })));
    expect(abs.searchParams.get('bios')).toBe('https://cdn.example.com/b.zip');
    expect(new URL(buildFrameUrl(cfg, game())).searchParams.has('bios')).toBe(false);
  });

  it('asks the frame to hide its own virtual gamepad for Stage 2 (spec D8)', () => {
    expect(new URL(buildFrameUrl(cfg, game(), { virtualGamepad: false })).searchParams.get('vgamepad')).toBe('0');
    expect(new URL(buildFrameUrl(cfg, game(), { virtualGamepad: true })).searchParams.has('vgamepad')).toBe(false);
    expect(new URL(buildFrameUrl(cfg, game())).searchParams.has('vgamepad')).toBe(false);
  });

  it('opens our own web games directly on the play site (FR-112)', () => {
    const own = game({ core: 'custom', rom_path: 'pinball-by-arcade-champs-v1/index.html' });
    expect(buildFrameUrl(cfg, own)).toBe('https://play.example.com/pinball-by-arcade-champs-v1/index.html');
  });

  it('refuses any other custom game and games without a rom', () => {
    expect(() => buildFrameUrl(cfg, game({ core: 'custom', rom_path: 'SpaceCadet/x.htm' }))).toThrow(/custom/i);
    expect(() => buildFrameUrl(cfg, game({ rom_path: null }))).toThrow(/rom/i);
  });
});

describe('buildHostedUrl', () => {
  it('builds the mobile route with the contest', () => {
    const u = new URL(buildHostedUrl(cfg, 'outrun', 'c-1'));
    expect(u.pathname).toBe('/m/play/outrun');
    expect(u.searchParams.get('contest')).toBe('c-1');
  });

  it('omits the contest when absent and encodes the slug', () => {
    expect(buildHostedUrl(cfg, 'a b', undefined)).toBe('https://play.example.com/m/play/a%20b');
  });
});

describe('buildPlayUrl', () => {
  it('selects by mode', () => {
    expect(buildPlayUrl('frame', cfg, game(), 'c-1')).toContain('/game-frame.html');
    expect(buildPlayUrl('hosted', cfg, game(), 'c-1')).toContain('/m/play/outrun');
  });
});

describe('projectRefFromUrl', () => {
  it('reads the project ref from a supabase url', () => {
    expect(projectRefFromUrl('https://abcd1234.supabase.co')).toBe('abcd1234');
  });
  it('throws for a non supabase host', () => {
    expect(() => projectRefFromUrl('https://example.com')).toThrow();
  });
});
