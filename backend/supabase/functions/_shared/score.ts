// Server-side score reading (FR-103). Same n8n workflow as the website, called only by the server.
// Normalisation follows the website's useScoreExtraction.ts (13 Nov 2026): a number, a numeric string or
// { score } is a score; anything else ("Error to fetch score", "Empty or Wrong Image", ...) is no score (null),
// never 0, so a failed read cannot look like a real result.

export interface ScoreRead { score: number | null; raw: string }

const valid = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0 && Number.isSafeInteger(Math.round(x));

export function normalizeScore(text: string): number | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw === 'number') return valid(raw) ? Math.round(raw) : null;
  if (typeof raw === 'string') {
    const v = Number(raw.trim());
    return raw.trim() !== '' && valid(v) ? Math.round(v) : null;
  }
  if (raw && typeof raw === 'object') {
    const s = (raw as Record<string, unknown>).score;
    if (valid(s)) return Math.round(s);
    if (typeof s === 'string' && s.trim() !== '' && valid(Number(s))) return Math.round(Number(s));
  }
  return null;
}

export class ReaderUnavailable extends Error {}

/**
 * Calls the mobile copy of the score workflow. `fetchFn` is injected for tests.
 * Throws ReaderUnavailable on network errors, timeouts and HTTP errors, so the caller can retry later.
 */
export async function readScore(
  opts: { url: string; secret: string; timeoutMs?: number; fetchFn?: typeof fetch },
  png: Uint8Array,
  gameName: string,
): Promise<ScoreRead> {
  const form = new FormData();
  form.append('data', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'screenshot.png');
  form.append('gamename', gameName);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 60_000);
  try {
    const res = await (opts.fetchFn ?? fetch)(opts.url, {
      method: 'POST',
      body: form,
      headers: { 'x-mobile-secret': opts.secret },
      signal: ctrl.signal,
    });
    const text = (await res.text()).slice(0, 2000);
    if (!res.ok) throw new ReaderUnavailable(`score reader ${res.status}`);
    return { score: normalizeScore(text), raw: text };
  } catch (e) {
    if (e instanceof ReaderUnavailable) throw e;
    throw new ReaderUnavailable(e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(timer);
  }
}

/** PNG signature check and size limits for uploaded screenshots. */
export function isPng(bytes: Uint8Array): boolean {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return bytes.length >= 500 && bytes.length <= 3 * 1024 * 1024 && sig.every((b, i) => bytes[i] === b);
}
