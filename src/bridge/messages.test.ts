// Traces to: Constitution Art. VI, plan 3.2, FR-050, FR-051, FR-031, FR-040
import { buildAppMessage, parsePageMessage } from './messages';

const env = (type: string, payload: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ v: 1, type, sessionId: 's1', ts: 1_700_000_000_000, payload, ...extra });

describe('parsePageMessage', () => {
  it('accepts a valid frame metric', () => {
    const r = parsePageMessage(env('metrics:frame', { fps: 59.8, droppedFrames: 1, maxGapMs: 40 }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.message.type).toBe('metrics:frame');
  });

  it('accepts page:ready, metrics:input, anticheat messages, error and input:observed', () => {
    const msgs = [
      env('page:ready', { emulatorCore: 'fceumm', version: 'frame-1', mode: 'frame' }),
      env('metrics:input', { delayMs: 12.5, source: 'touch' }),
      env('anticheat:focus', { event: 'focus_lost' }),
      env('anticheat:verdict', { status: 'clean', reasons: [] }),
      env('input:observed', { kind: 'overlay', count: 3 }),
      env('error', { code: 'rom_fetch', message: 'Failed to fetch ROM: 404' }),
      env('screenshot:taken', { index: 3, storagePath: 'u/s_3.png' }),
    ];
    for (const m of msgs) expect(parsePageMessage(m).ok).toBe(true);
  });

  it('accepts a png screenshot data url with an index of 1, 2 or 3', () => {
    const r = parsePageMessage(env('screenshot:captured', { index: 3, dataUrl: 'data:image/png;base64,AAAA' }));
    expect(r.ok).toBe(true);
  });

  it('rejects malformed json', () => {
    const r = parsePageMessage('{not json');
    expect(r.ok).toBe(false);
  });

  it('rejects an unknown type', () => {
    const r = parsePageMessage(env('wallet:topup', { amount: 100 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/type/i);
  });

  it('rejects a wrong protocol version', () => {
    expect(parsePageMessage(env('page:ready', { emulatorCore: 'x', version: '1', mode: 'frame' }, { v: 2 })).ok).toBe(false);
  });

  it('rejects out of range numbers', () => {
    expect(parsePageMessage(env('metrics:frame', { fps: -1, droppedFrames: 0, maxGapMs: 0 })).ok).toBe(false);
    expect(parsePageMessage(env('metrics:frame', { fps: 500, droppedFrames: 0, maxGapMs: 0 })).ok).toBe(false);
    expect(parsePageMessage(env('metrics:input', { delayMs: -3, source: 'touch' })).ok).toBe(false);
  });

  it('rejects a screenshot that is not a png data url or has a bad index', () => {
    expect(parsePageMessage(env('screenshot:captured', { index: 3, dataUrl: 'https://evil.example/x.png' })).ok).toBe(false);
    expect(parsePageMessage(env('screenshot:captured', { index: 3, dataUrl: 'data:text/html;base64,AAAA' })).ok).toBe(false);
    expect(parsePageMessage(env('screenshot:captured', { index: 4, dataUrl: 'data:image/png;base64,AAAA' })).ok).toBe(false);
  });

  it('rejects an oversized message before parsing it', () => {
    const big = 'data:image/png;base64,' + 'A'.repeat(9 * 1024 * 1024);
    const r = parsePageMessage(env('screenshot:captured', { index: 3, dataUrl: big }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/large|size/i);
  });

  it('rejects a message that carries a token field (Art. VI.4)', () => {
    const r = parsePageMessage(env('page:ready', { emulatorCore: 'x', version: '1', mode: 'frame', accessToken: 'abc' }));
    expect(r.ok).toBe(false);
  });

  it('rejects non-object payloads and non-string input', () => {
    expect(parsePageMessage(env('page:ready', 'oops')).ok).toBe(false);
    expect(parsePageMessage(undefined as unknown as string).ok).toBe(false);
  });
});

describe('buildAppMessage', () => {
  it('wraps a valid command in the envelope', () => {
    const m = buildAppMessage('app:state', { state: 'background' }, { sessionId: 's1', ts: 5 });
    expect(m).toEqual({ v: 1, type: 'app:state', sessionId: 's1', ts: 5, payload: { state: 'background' } });
  });

  it('throws on an invalid payload', () => {
    // @ts-expect-error deliberately wrong
    expect(() => buildAppMessage('app:state', { state: 'sleeping' }, { sessionId: 's1', ts: 5 })).toThrow();
    // @ts-expect-error deliberately wrong
    expect(() => buildAppMessage('screenshot:request', { index: 9 }, { sessionId: 's1', ts: 5 })).toThrow();
  });

  it('marks overlay input as synthetic', () => {
    const m = buildAppMessage(
      'input:press',
      { button: 'a', key: 'z', code: 'KeyZ', keyCode: 90, synthetic: true },
      { sessionId: 's1', ts: 5 },
    );
    expect(m.payload).toMatchObject({ synthetic: true });
  });
});
