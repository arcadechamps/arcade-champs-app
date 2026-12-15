// Traces to: FR-050, FR-051, FR-042, FR-043, plan 3.3 (shim responsibilities)
import { buildShim } from './shim';

type Handler = (e: any) => void;

function harness(options: { mode?: 'frame' | 'hosted'; metrics?: boolean } = {}) {
  let now = 0;
  const posted: any[] = [];
  const listeners: Record<string, Handler[]> = {};
  const docListeners: Record<string, Handler[]> = {};
  const dispatched: any[] = [];
  let rafCb: ((t: number) => void) | null = null;

  const add = (store: Record<string, Handler[]>) => (type: string, fn: Handler) => {
    (store[type] ||= []).push(fn);
  };
  const win: any = {
    ReactNativeWebView: { postMessage: (s: string) => posted.push(JSON.parse(s)) },
    addEventListener: add(listeners),
    dispatchEvent: (e: any) => {
      dispatched.push(e);
      (listeners[e.type] || []).forEach((f) => f(e));
      return true;
    },
    location: { search: '?rom=r&core=fceumm&title=T' },
  };
  win.window = win;
  win.parent = win;
  const doc: any = {
    addEventListener: add(docListeners),
    dispatchEvent: (e: any) => {
      dispatched.push(e);
      (docListeners[e.type] || []).forEach((f) => f(e));
      return true;
    },
    hidden: false,
  };
  class FakeEvent {
    type: string;
    constructor(type: string, init: Record<string, unknown> = {}) {
      this.type = type;
      Object.assign(this, init);
    }
  }
  const perf = { now: () => now };
  const raf = (cb: (t: number) => void) => {
    rafCb = cb;
    return 1;
  };
  const code = buildShim({ mode: options.mode ?? 'frame', metrics: options.metrics ?? true });
  new Function('window', 'document', 'performance', 'requestAnimationFrame', 'KeyboardEvent', 'Event', 'MessageEvent', code)(
    win, doc, perf, raf, FakeEvent, FakeEvent, FakeEvent,
  );

  return {
    posted,
    dispatched,
    win,
    doc,
    listeners,
    docListeners,
    frames(fps: number, seconds: number, gapAt?: { atMs: number; gapMs: number }) {
      const step = 1000 / fps;
      const end = now + seconds * 1000;
      let gapDone = false;
      while (now < end) {
        let dt = step;
        if (gapAt && !gapDone && now >= gapAt.atMs) {
          dt = gapAt.gapMs;
          gapDone = true;
        }
        now += dt;
        rafCb?.(now);
      }
    },
    advance(ms: number) { now += ms; },
    now: () => now,
    receive(msg: object) { win.__AC.receive(msg); },
    message(data: object) { (listeners.message || []).forEach((f) => f({ data, source: win })); },
    touch() { (listeners.touchstart || []).forEach((f) => f({ timeStamp: now })); },
    ofType(t: string) { return posted.filter((m) => m.type === t); },
  };
}

const env = (type: string, payload: object) => ({ v: 1, type, sessionId: 's1', ts: 1, payload });

describe('shim: legacy message translation (frame mode)', () => {
  it('turns emulator_game_start into page:ready with the core from the url', () => {
    const h = harness();
    h.message({ type: 'emulator_game_start' });
    const ready = h.ofType('page:ready');
    expect(ready).toHaveLength(1);
    expect(ready[0].payload).toMatchObject({ emulatorCore: 'fceumm', mode: 'frame' });
  });

  it('turns emulator_screenshot into screenshot:captured with the index', () => {
    const h = harness();
    h.message({ type: 'emulator_screenshot', data: 'data:image/png;base64,AAAA', index: 3 });
    expect(h.ofType('screenshot:captured')[0].payload).toEqual({ index: 3, dataUrl: 'data:image/png;base64,AAAA' });
  });

  it('counts keyboard and gamepad events as input:observed without sending key names', () => {
    const h = harness();
    h.message({ type: 'keyboard-event', key: 'z', code: 'KeyZ', timestamp: 1 });
    h.message({ type: 'keyboard-event', key: 'x', code: 'KeyX', timestamp: 2 });
    h.message({ type: 'gamepad-event', gamepadIndex: 0, button: 1, timestamp: 3 });
    h.frames(60, 1.1);
    const seen = h.ofType('input:observed').map((m) => [m.payload.kind, m.payload.count]);
    expect(seen).toEqual([['key', 2], ['gamepad', 1]]);
    expect(JSON.stringify(h.posted)).not.toContain('KeyZ');
  });

  it('ignores messages of other types and does not echo app commands back', () => {
    const h = harness();
    h.message({ type: 'CAPTURE_SCREENSHOT', index: 1 });
    h.message({ type: 'something-else' });
    expect(h.posted).toHaveLength(0);
  });
});

describe('shim: frame metrics', () => {
  it('reports about 60 fps for steady 60 fps', () => {
    const h = harness();
    h.frames(60, 3);
    const frames = h.ofType('metrics:frame');
    expect(frames.length).toBeGreaterThanOrEqual(2);
    expect(frames[0].payload.fps).toBeGreaterThanOrEqual(58);
    expect(frames[0].payload.fps).toBeLessThanOrEqual(61);
    expect(frames[0].payload.droppedFrames).toBe(0);
  });

  it('reports the longest gap and the dropped frames for a stall', () => {
    const h = harness();
    h.frames(60, 1.2);
    h.frames(60, 1, { atMs: h.now(), gapMs: 1200 });
    const worst = h.ofType('metrics:frame').reduce((a, m) => (m.payload.maxGapMs > a ? m.payload.maxGapMs : a), 0);
    expect(worst).toBeGreaterThanOrEqual(1200);
    const dropped = h.ofType('metrics:frame').reduce((a, m) => a + m.payload.droppedFrames, 0);
    expect(dropped).toBeGreaterThan(50);
  });

  it('stops metrics when config:set metrics=false and resumes when true', () => {
    const h = harness();
    h.receive(env('config:set', { metrics: false }));
    h.frames(60, 3);
    expect(h.ofType('metrics:frame')).toHaveLength(0);
    h.receive(env('config:set', { metrics: true }));
    h.frames(60, 3);
    expect(h.ofType('metrics:frame').length).toBeGreaterThan(0);
  });

  it('sends nothing when metrics are off from the start', () => {
    const h = harness({ metrics: false });
    h.frames(60, 3);
    h.touch();
    h.frames(60, 0.1);
    expect(h.ofType('metrics:frame')).toHaveLength(0);
    expect(h.ofType('metrics:input')).toHaveLength(0);
  });
});

describe('shim: touch delay', () => {
  it('reports the delay from touchstart to the next animation frame', () => {
    const h = harness();
    h.frames(60, 0.1);
    h.touch();
    h.advance(20);
    h.frames(60, 0.02);
    const input = h.ofType('metrics:input');
    expect(input).toHaveLength(1);
    expect(input[0].payload.delayMs).toBeGreaterThanOrEqual(20);
    expect(input[0].payload.delayMs).toBeLessThan(40);
  });
});

describe('shim: app state (FR-043)', () => {
  it('maps background to blur, hidden and a focus_lost message', () => {
    const h = harness();
    h.receive(env('app:state', { state: 'background' }));
    expect(h.dispatched.some((e) => e.type === 'blur')).toBe(true);
    expect(h.dispatched.some((e) => e.type === 'visibilitychange')).toBe(true);
    expect(h.doc.hidden).toBe(true);
    expect(h.ofType('anticheat:focus').map((m) => m.payload.event)).toEqual(['focus_lost']);
  });

  it('maps inactive to blur and focus_lost, and active back to focus_gained', () => {
    const h = harness();
    h.receive(env('app:state', { state: 'inactive' }));
    h.receive(env('app:state', { state: 'active' }));
    expect(h.ofType('anticheat:focus').map((m) => m.payload.event)).toEqual(['focus_lost', 'focus_gained']);
    expect(h.doc.hidden).toBe(false);
    expect(h.dispatched.some((e) => e.type === 'focus')).toBe(true);
  });

  it('does not repeat a focus event when the state does not change', () => {
    const h = harness();
    h.receive(env('app:state', { state: 'background' }));
    h.receive(env('app:state', { state: 'inactive' }));
    expect(h.ofType('anticheat:focus')).toHaveLength(1);
  });
});

describe('shim: synthetic input (FR-042, ADR-007)', () => {
  const press = (type: 'input:press' | 'input:release') =>
    env(type, { button: 'a', key: 'z', code: 'KeyZ', keyCode: 90, synthetic: true });

  it('dispatches a marked keyboard event for a press and a release', () => {
    const h = harness();
    h.receive(press('input:press'));
    h.receive(press('input:release'));
    const keys = h.dispatched.filter((e) => e.type === 'keydown' || e.type === 'keyup');
    expect(keys.map((e) => e.type)).toEqual(['keydown', 'keyup']);
    expect(keys[0]).toMatchObject({ key: 'z', code: 'KeyZ', keyCode: 90, __synthetic: true });
    h.frames(60, 1.1);
    expect(h.ofType('input:observed').map((m) => [m.payload.kind, m.payload.count])).toEqual([['overlay', 1]]);
  });

  it('drops all input after session:end', () => {
    const h = harness();
    h.receive(env('session:end', { reason: 'completed' }));
    h.receive(press('input:press'));
    h.receive(press('input:release'));
    expect(h.dispatched.filter((e) => e.type === 'keydown' || e.type === 'keyup')).toHaveLength(0);
  });

  it('ignores a message without the envelope version', () => {
    const h = harness();
    expect(() => h.receive({ type: 'input:press', payload: {} })).not.toThrow();
    expect(h.dispatched.filter((e) => e.type === 'keydown')).toHaveLength(0);
  });
});

describe('shim: commands to the frame (frame mode)', () => {
  it('maps screenshot:request to the frame CAPTURE_SCREENSHOT message', () => {
    const h = harness();
    const seen: any[] = [];
    h.listeners.message?.push((e: any) => seen.push(e.data));
    h.receive(env('screenshot:request', { index: 2 }));
    expect(seen.some((d) => d.type === 'CAPTURE_SCREENSHOT' && d.index === 2)).toBe(true);
  });

  it('maps session:end to END_SESSION_PAUSE', () => {
    const h = harness();
    const seen: any[] = [];
    h.listeners.message?.push((e: any) => seen.push(e.data));
    h.receive(env('session:end', { reason: 'completed' }));
    expect(seen.some((d) => d.type === 'END_SESSION_PAUSE')).toBe(true);
  });

  it('in hosted mode does not synthesise frame commands', () => {
    const h = harness({ mode: 'hosted' });
    const seen: any[] = [];
    h.listeners.message?.push((e: any) => seen.push(e.data));
    h.receive(env('screenshot:request', { index: 2 }));
    expect(seen.some((d) => d.type === 'CAPTURE_SCREENSHOT')).toBe(false);
  });
});
