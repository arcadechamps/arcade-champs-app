// Implements: FR-013, Art. VI.2. Exact-origin matching only; no suffix tricks.

export const EMULATOR_CDN_ORIGIN = 'https://cdn.emulatorjs.org';

/** Hosts the website's human check (Turnstile, reCAPTCHA) loads from. Add only on the sign-up screen. */
export const SIGNUP_CHECK_ORIGINS = [
  'https://challenges.cloudflare.com',
  'https://www.google.com',
  'https://www.gstatic.com',
  'https://www.recaptcha.net',
] as const;

export function buildAllowedOrigins(cfg: { playBaseUrl: string; supabaseUrl: string; extra?: string[] }): string[] {
  const origins = [new URL(cfg.playBaseUrl).origin, new URL(cfg.supabaseUrl).origin, EMULATOR_CDN_ORIGIN, ...(cfg.extra ?? [])];
  return [...new Set(origins)];
}

export function isAllowedUrl(url: string, allowedOrigins: readonly string[]): boolean {
  if (url === 'about:blank') return true;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;
  return allowedOrigins.includes(parsed.origin);
}
