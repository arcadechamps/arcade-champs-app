// Traces to: FR-032, FR-034
import { assessScreenshot, dataUrlToBase64, withRetry } from './screenshots';

// Minimal PNG header: signature + IHDR with width/height
function pngDataUrl(width: number, height: number, totalBytes: number): string {
  const bytes = new Uint8Array(Math.max(totalBytes, 33));
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  const dv = new DataView(bytes.buffer);
  dv.setUint32(16, width);
  dv.setUint32(20, height);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ^ (i > 33 ? (i * 37) & 0xff : 0));
  return 'data:image/png;base64,' + btoa(bin);
}

describe('dataUrlToBase64', () => {
  it('strips the prefix', () => {
    expect(dataUrlToBase64('data:image/png;base64,QUJD')).toBe('QUJD');
  });
  it('throws for anything that is not a png data url', () => {
    expect(() => dataUrlToBase64('data:text/plain;base64,QUJD')).toThrow();
    expect(() => dataUrlToBase64('QUJD')).toThrow();
  });
});

describe('assessScreenshot', () => {
  it('passes a normal capture', () => {
    const a = assessScreenshot(pngDataUrl(640, 480, 60_000));
    expect(a.flaggedBlank).toBe(false);
    expect(a.width).toBe(640);
    expect(a.height).toBe(480);
    expect(a.bytes).toBe(60_000);
  });

  it('flags tiny data (under 500 bytes), like the website does', () => {
    expect(assessScreenshot(pngDataUrl(640, 480, 300)).flaggedBlank).toBe(true);
  });

  it('flags a png that is implausibly small for its size (likely one colour)', () => {
    const a = assessScreenshot(pngDataUrl(1280, 720, 2_000));
    expect(a.flaggedBlank).toBe(true);
    expect(a.reason).toMatch(/uniform|blank/i);
  });

  it('flags something that is not a png', () => {
    const a = assessScreenshot('data:image/png;base64,' + btoa('hello world, not a png at all, definitely not'.repeat(20)));
    expect(a.flaggedBlank).toBe(true);
  });
});

describe('withRetry', () => {
  const sleeps: number[] = [];
  const sleep = async (ms: number) => { sleeps.push(ms); };
  beforeEach(() => { sleeps.length = 0; });

  it('returns on first success without waiting', async () => {
    const r = await withRetry(async () => 'ok', { attempts: 3, backoffMs: 500, sleep });
    expect(r).toEqual({ ok: true, value: 'ok', attempts: 1, errors: [] });
    expect(sleeps).toEqual([]);
  });

  it('retries with exponential backoff and records each error', async () => {
    let n = 0;
    const r = await withRetry(async () => { n++; if (n < 3) throw new Error('boom' + n); return 'done'; }, { attempts: 3, backoffMs: 500, sleep });
    expect(r.ok).toBe(true);
    expect(r.attempts).toBe(3);
    expect(r.errors).toEqual(['boom1', 'boom2']);
    expect(sleeps).toEqual([500, 1000]);
  });

  it('gives up after the limit and reports failure', async () => {
    const r = await withRetry(async () => { throw new Error('nope'); }, { attempts: 3, backoffMs: 100, sleep });
    expect(r.ok).toBe(false);
    expect(r.attempts).toBe(3);
    expect(r.errors).toHaveLength(3);
    expect(sleeps).toEqual([100, 200]);
  });
});
