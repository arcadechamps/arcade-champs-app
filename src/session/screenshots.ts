// Implements: FR-032, FR-034.

const PREFIX = 'data:image/png;base64,';

export function dataUrlToBase64(dataUrl: string): string {
  if (!dataUrl.startsWith(PREFIX)) throw new Error('Not a PNG data URL');
  return dataUrl.slice(PREFIX.length);
}

export interface ScreenshotAssessment {
  bytes: number;
  width: number | null;
  height: number | null;
  flaggedBlank: boolean;
  reason?: string;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Below this many compressed bytes per pixel, a PNG is almost certainly one flat colour. */
const MIN_BYTES_PER_PIXEL = 0.005;
const MIN_BYTES = 500;

function decodeHead(b64: string, nBytes: number): Uint8Array {
  const chars = Math.ceil((nBytes / 3) * 4);
  const bin = atob(b64.slice(0, chars + (4 - (chars % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function assessScreenshot(dataUrl: string): ScreenshotAssessment {
  let b64: string;
  try {
    b64 = dataUrlToBase64(dataUrl);
  } catch {
    return { bytes: 0, width: null, height: null, flaggedBlank: true, reason: 'not a png data url' };
  }
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  const bytes = Math.floor((b64.length * 3) / 4) - padding;
  if (bytes < MIN_BYTES) return { bytes, width: null, height: null, flaggedBlank: true, reason: 'blank: under 500 bytes' };

  let head: Uint8Array;
  try {
    head = decodeHead(b64, 24);
  } catch {
    return { bytes, width: null, height: null, flaggedBlank: true, reason: 'not decodable' };
  }
  if (head.length < 24 || PNG_SIG.some((v, i) => head[i] !== v)) {
    return { bytes, width: null, height: null, flaggedBlank: true, reason: 'not a png (bad signature)' };
  }
  const dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const width = dv.getUint32(16);
  const height = dv.getUint32(20);
  if (width > 0 && height > 0 && bytes / (width * height) < MIN_BYTES_PER_PIXEL) {
    return { bytes, width, height, flaggedBlank: true, reason: 'blank: uniform image (too small for its size)' };
  }
  return { bytes, width, height, flaggedBlank: false };
}

export interface RetryResult<T> {
  ok: boolean;
  value?: T;
  attempts: number;
  errors: string[];
}

export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: { attempts: number; backoffMs: number; sleep?: (ms: number) => Promise<void> },
): Promise<RetryResult<T>> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const errors: string[] = [];
  for (let attempt = 1; attempt <= opts.attempts; attempt++) {
    try {
      const value = await fn(attempt);
      return { ok: true, value, attempts: attempt, errors };
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
      if (attempt < opts.attempts) await sleep(opts.backoffMs * 2 ** (attempt - 1));
    }
  }
  return { ok: false, attempts: opts.attempts, errors };
}
