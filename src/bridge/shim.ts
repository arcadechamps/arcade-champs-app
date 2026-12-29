// Implements: plan 3.3. Injected into the WebView before the page loads.
// Keep this small: no network access, no eval, no reading of tokens (Art. VI).
import { safeJson } from './commands';

export interface ShimOptions {
  mode: 'frame' | 'hosted';
  metrics: boolean;
  /** FR-112: the page is one of our own web games, not the emulator frame. */
  ownGame?: boolean;
}

// The body below is plain ES2017 that runs inside the WebView. It is a template string on purpose:
// it is serialised, not imported. The unit tests execute it against a stub window.
const BODY = `
(function () {
  if (window.__AC) return;
  var cfg = __CFG__;
  var metricsOn = cfg.metrics;
  var sessionEnded = false;
  var sessionId = null;
  var focusLost = false;
  var hiddenNow = false;
  var readySent = false;
  var errorCount = 0;
  var counts = { key: 0, gamepad: 0, touch: 0, overlay: 0 };

  function send(type, payload) {
    try {
      var rn = window.ReactNativeWebView;
      if (rn && rn.postMessage) {
        rn.postMessage(JSON.stringify({ v: 1, type: type, sessionId: sessionId, ts: Date.now(), payload: payload }));
      }
    } catch (e) {}
  }

  function coreFromUrl() {
    if (cfg.ownGame) return 'custom';
    try { return new URLSearchParams(window.location.search).get('core') || 'unknown'; } catch (e) { return 'unknown'; }
  }

  /* ---- FR-112: our own games only talk to a parent page of the same site. In the app they are the top page,
     so this stands in for the website's player: what the game posts comes back to this window. ---- */
  var sitePage = null;
  if (cfg.ownGame) {
    sitePage = {
      location: window.location,
      postMessage: function (data) { window.postMessage(data, window.location.origin); }
    };
    try {
      Object.defineProperty(window, 'parent', { configurable: true, get: function () { return sitePage; }, set: function () {} });
    } catch (e) {}
  }

  /* ---- frame mode: translate the website frame's legacy messages ---- */
  if (cfg.mode === 'frame') {
    // FR-015: the app's Start session tap is the start gesture, so EmulatorJS starts on load.
    try {
      Object.defineProperty(window, 'EJS_startOnLoaded', { configurable: true, get: function () { return true; }, set: function () {} });
    } catch (e) {}
    window.addEventListener('message', function (e) {
      var d = e && e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'emulator_game_start') {
        if (readySent) return;
        readySent = true;
        send('page:ready', { emulatorCore: coreFromUrl(), version: 'frame-1', mode: 'frame' });
      } else if (d.type === 'emulator_screenshot') {
        send('screenshot:captured', { index: d.index === 1 || d.index === 2 ? d.index : 3, dataUrl: String(d.data || '') });
      } else if (d.type === 'keyboard-event') {
        // Our games report a tap as a key named Touch; touchstart below already counts it.
        if (d.key !== 'Touch') counts.key++;
      } else if (d.type === 'gamepad-event') {
        counts.gamepad++;
      }
    });
  }

  /* ---- frame rate, dropped frames, longest gap, touch delay, input counts ---- */
  var lastTs = null, windowStart = null, frameCount = 0, dropped = 0, maxGap = 0, pendingTouch = null;

  function flush(ts) {
    var elapsed = ts - windowStart;
    if (metricsOn && elapsed > 0) {
      send('metrics:frame', {
        fps: Math.min(240, (frameCount * 1000) / elapsed),
        droppedFrames: dropped,
        maxGapMs: maxGap
      });
    }
    ['key', 'gamepad', 'touch', 'overlay'].forEach(function (k) {
      if (counts[k] > 0) { send('input:observed', { kind: k, count: counts[k] }); counts[k] = 0; }
    });
    windowStart = ts; frameCount = 0; dropped = 0; maxGap = 0;
  }

  function tick(ts) {
    if (lastTs !== null) {
      var gap = ts - lastTs;
      if (metricsOn) {
        frameCount++;
        if (gap > maxGap) maxGap = gap;
        if (gap > 25) dropped += Math.max(0, Math.round(gap / 16.7) - 1);
      }
    }
    lastTs = ts;
    if (windowStart === null) windowStart = ts;
    if (pendingTouch !== null) {
      if (metricsOn) send('metrics:input', { delayMs: Math.max(0, Math.min(60000, ts - pendingTouch)), source: 'touch' });
      pendingTouch = null;
    }
    if (ts - windowStart >= 1000) flush(ts);
    requestAnimationFrame(tick);
  }

  window.addEventListener('touchstart', function (e) {
    counts.touch++;
    if (metricsOn && pendingTouch === null) {
      pendingTouch = typeof e.timeStamp === 'number' && e.timeStamp > 0 ? e.timeStamp : performance.now();
    }
  }, { capture: true, passive: true });

  /* ---- focus: make app state look like a browser tab switch (FR-043) ---- */
  try {
    Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return hiddenNow; } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return hiddenNow ? 'hidden' : 'visible'; } });
  } catch (e) {}

  function setAppState(state) {
    var lost = state !== 'active';
    var wantHidden = state === 'background';
    if (wantHidden !== hiddenNow) {
      hiddenNow = wantHidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }
    if (lost !== focusLost) {
      focusLost = lost;
      window.dispatchEvent(new Event(lost ? 'blur' : 'focus'));
      send('anticheat:focus', { event: lost ? 'focus_lost' : 'focus_gained' });
    }
  }

  /* ---- commands from the app ---- */
  function frameCommand(data) {
    var ev = new MessageEvent('message', { data: data, origin: window.location.origin });
    if (sitePage) Object.defineProperty(ev, 'source', { value: sitePage });
    window.dispatchEvent(ev);
  }

  function receive(msg) {
    if (!msg || msg.v !== 1 || typeof msg.type !== 'string') return;
    var p = msg.payload || {};
    if (typeof msg.sessionId === 'string') sessionId = msg.sessionId;
    switch (msg.type) {
      case 'session:start':
        sessionEnded = false;
        break;
      case 'config:set':
        metricsOn = !!p.metrics;
        if (!metricsOn) { pendingTouch = null; frameCount = 0; dropped = 0; maxGap = 0; }
        break;
      case 'app:state':
        setAppState(p.state);
        break;
      case 'screenshot:request':
        if (cfg.mode === 'frame') frameCommand({ type: 'CAPTURE_SCREENSHOT', index: p.index });
        break;
      case 'session:end':
        sessionEnded = true;
        if (cfg.mode === 'frame' && p.reason === 'completed') frameCommand({ type: 'END_SESSION_PAUSE' });
        break;
      case 'input:press':
      case 'input:release':
        if (sessionEnded) return;
        var ev = new KeyboardEvent(msg.type === 'input:press' ? 'keydown' : 'keyup', {
          key: p.key, code: p.code, keyCode: p.keyCode, which: p.keyCode, bubbles: true, cancelable: true
        });
        ev.__synthetic = true;
        document.dispatchEvent(ev);
        if (msg.type === 'input:press') counts.overlay++;
        break;
    }
  }

  window.addEventListener('error', function (e) {
    if (errorCount++ < 10) send('error', { code: 'js_error', message: String((e && e.message) || 'error').slice(0, 500) });
  });

  window.__AC = { receive: receive, send: send, version: 1 };
  requestAnimationFrame(tick);
})();
true;
`;

export function buildShim(options: ShimOptions): string {
  return BODY.replace('__CFG__', safeJson({ mode: options.mode, metrics: options.metrics, ownGame: !!options.ownGame }));
}
