// Traces to: FR-013, Constitution Art. VI.2
import { buildAllowedOrigins, isAllowedUrl, SIGNUP_CHECK_ORIGINS } from './allowlist';

const origins = buildAllowedOrigins({
  playBaseUrl: 'https://play.arcadechamps.com',
  supabaseUrl: 'https://abc.supabase.co',
});

describe('buildAllowedOrigins', () => {
  it('contains the play site, supabase and the emulator cdn', () => {
    expect(origins).toEqual(
      expect.arrayContaining([
        'https://play.arcadechamps.com',
        'https://abc.supabase.co',
        'https://cdn.emulatorjs.org',
      ]),
    );
  });
});

describe('isAllowedUrl', () => {
  it('allows urls on an allowed origin, any path', () => {
    expect(isAllowedUrl('https://play.arcadechamps.com/game-frame.html?rom=x', origins)).toBe(true);
    expect(isAllowedUrl('https://cdn.emulatorjs.org/stable/data/loader.js', origins)).toBe(true);
  });

  it('allows about:blank', () => {
    expect(isAllowedUrl('about:blank', origins)).toBe(true);
  });

  it('rejects look-alike hosts', () => {
    expect(isAllowedUrl('https://play.arcadechamps.com.evil.example/', origins)).toBe(false);
    expect(isAllowedUrl('https://evilplay.arcadechamps.com/', origins)).toBe(false);
    expect(isAllowedUrl('https://play.arcadechamps.com@evil.example/', origins)).toBe(false);
  });

  it('rejects other schemes and a downgraded scheme', () => {
    expect(isAllowedUrl('http://play.arcadechamps.com/', origins)).toBe(false);
    expect(isAllowedUrl('javascript:alert(1)', origins)).toBe(false);
    expect(isAllowedUrl('data:text/html,<h1>x</h1>', origins)).toBe(false);
    expect(isAllowedUrl('file:///etc/passwd', origins)).toBe(false);
  });

  it('rejects garbage', () => {
    expect(isAllowedUrl('', origins)).toBe(false);
    expect(isAllowedUrl('not a url', origins)).toBe(false);
  });

  it('allows the human-check hosts only when they are added', () => {
    expect(isAllowedUrl('https://challenges.cloudflare.com/turnstile/v0/api.js', origins)).toBe(false);
    const withCheck = [...origins, ...SIGNUP_CHECK_ORIGINS];
    expect(isAllowedUrl('https://challenges.cloudflare.com/turnstile/v0/api.js', withCheck)).toBe(true);
  });

  it('allows http for localhost development only if listed', () => {
    const dev = buildAllowedOrigins({ playBaseUrl: 'http://localhost:8080', supabaseUrl: 'https://abc.supabase.co' });
    expect(isAllowedUrl('http://localhost:8080/game-frame.html', dev)).toBe(true);
    expect(isAllowedUrl('http://localhost:9999/', dev)).toBe(false);
  });
});
