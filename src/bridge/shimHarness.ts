// Test helper (not shipped): runs the in-page shim against fake window/document objects.
import { buildShim } from './shim';

type Handler = (e: any) => void;

export function harness(options: { mode?: 'frame' | 'hosted'; metrics?: boolean; ownGame?: boolean } = {}) {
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
    location: { search: '?rom=r&core=fceumm&title=T', origin: 'https://play.example.com' },
    // Like a browser: a page that posts to itself hears it as a message event.
    postMessage: (data: object) => (listeners.message || []).forEach((f) => f({ data, source: win, origin: 'https://play.example.com' })),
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
  const code = buildShim({ mode: options.mode ?? 'frame', metrics: options.metrics ?? true, ownGame: options.ownGame ?? false });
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
