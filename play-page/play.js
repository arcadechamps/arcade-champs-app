/*
 * Arcade Champs mobile play page: contest lockdown and anti-cheat telemetry.
 * Owner: Hamza (backend / anti-cheat). Implements spec FR-090 to FR-097 (docs/spec.md, section 4, "Play page").
 * Contract: docs/bridge-contract.md. Tests: src/bridge/playPage.test.ts.
 *
 * Plain ES2017, no build step. Loaded by play-page/index.html. Runs inside the app's WebView and in any browser.
 * Everything here is client-side and therefore attacker-controlled: it produces evidence, never a verdict.
 *
 * Verified against EmulatorJS 4.2.3 source (data/src/GameManager.js, data/src/emulator.js):
 *  - GameManager.simulateInput(player, index, value) is the single path for keyboard, Gamepad API and touch.
 *  - indexes 24..29 = quick save, quick load, save slot, fast forward, rewind, slow motion.
 *  - the keyboard listener sits on emulator.elements.parent (#game), so events dispatched on document never reach it.
 *  - the context menu calls gameManager.quickSave/quickLoad directly (not through simulateInput).
 *  - EJS_disableLocalStorage = true stops saved settings, control maps and cheats from loading.
 */
(function (root) {
  'use strict';

  var PAGE_VERSION = 'play-1.0.1';
  var EJS_VERSION = '4.2.3';
  var EJS_DATA_PATH = 'https://cdn.emulatorjs.org/' + EJS_VERSION + '/data/';

  var SPECIAL_MIN = 24; // quick save
  var SPECIAL_MAX = 29; // slow motion
  var FLUSH_MS = 500;
  var FRAME_SAMPLE_MS = 2000;
  var WATCHDOG_MS = 1000;
  var MAX_EVENTS = 5000;
  var MAX_BATCH = 200;
  var SCREENSHOT_DEBOUNCE_MS = 3000;
  var KEY_SOURCE_WINDOW_MS = 50;

  /**
   * Creates the play controller. `env` carries every browser dependency so tests can drive it with fakes:
   * { window, document, params (URLSearchParams-like with get()), now(), perfNow(), setInterval, clearInterval,
   *   setTimeout, requestAnimationFrame }
   */
  function createPlay(env) {
    var win = env.window;
    var doc = env.document;
    var params = env.params;

    var contest = params.get('mode') !== 'free';
    var platform = sanitize(params.get('platform') || (win.ReactNativeWebView ? 'mobile' : 'web'), 16);
    var virtualGamepad = params.get('vgamepad') !== '0';

    var state = {
      started: false,
      ended: false,
      injecting: false, // our own end-of-session pause
      overlay: false, // a press sent by the app's native overlay (Stage 2)
      t0: null, // perfNow() at game start; event times are relative to this
      padState: {},
      touchesDown: 0,
      lastKeyPerf: -1e9,
      inputBuf: [],
      touchBuf: [],
      totals: { inputs: 0, touches: 0, blocked: 0, speedResets: 0, overlay: 0, droppedAfterEnd: 0 },
      rafTicks: 0,
      screenshotSentAt: -1e9,
      screenshotIndex: null,
      timers: [],
      recorder: null,
    };

    /* ---------------- outgoing messages ----------------
     * Always window.parent.postMessage. In the app the page is the WebView's top page (parent === window),
     * so the app's injected shim receives it on this window and forwards it in its v1 envelope.
     * Never call ReactNativeWebView.postMessage here: that would bypass the shim and its schema checks. */
    function post(msg) {
      try {
        win.parent.postMessage(msg, '*');
      } catch (e) {
        /* nothing useful to do */
      }
    }

    function rel() {
      return state.t0 === null ? 0 : Math.round(env.perfNow() - state.t0);
    }

    /* ---------------- input path ---------------- */
    function sourceNow() {
      if (state.overlay) return 'overlay';
      if (env.perfNow() - state.lastKeyPerf <= KEY_SOURCE_WINDOW_MS) return 'key';
      if (state.touchesDown > 0) return 'touch';
      return 'pad';
    }

    /** Returns true when the call may reach the emulator. Pure decision + bookkeeping. */
    function onInput(player, index, value) {
      if (state.ended && !state.injecting) {
        state.totals.droppedAfterEnd++;
        return false;
      }
      var key = player + ':' + index;
      var prev = state.padState[key] || 0;
      state.padState[key] = value;
      if (contest && index >= SPECIAL_MIN && index <= SPECIAL_MAX) {
        // Count press edges only: a held key repeats keydown, which is one attempt, not many.
        if (value && prev === 0) {
          state.totals.blocked++;
          post({ type: 'ac_blocked_input', index: index, t: rel() });
        }
        return false;
      }
      if (!state.injecting && prev === 0 && value !== 0 && state.totals.inputs < MAX_EVENTS) {
        var src = sourceNow();
        state.totals.inputs++;
        if (src === 'overlay') state.totals.overlay++;
        state.inputBuf.push({ t: rel(), p: player, i: index, s: src });
      }
      return true;
    }

    function guard(gm, name) {
      var fn = gm[name];
      if (typeof fn !== 'function' || fn.__acGuarded) return;
      var guarded = function () {
        if (contest) {
          state.totals.blocked++;
          post({ type: 'ac_blocked_input', index: -1, fn: name, t: rel() });
          return false;
        }
        return fn.apply(gm, arguments);
      };
      guarded.__acGuarded = true;
      gm[name] = guarded;
    }

    /** Wraps the emulator's input and state functions. Safe to call repeatedly. */
    function wrapGameManager(gm) {
      if (!gm || typeof gm.simulateInput !== 'function') return false;
      if (!gm.simulateInput.__acWrapped) {
        var orig = gm.simulateInput;
        var wrapped = function (player, index, value) {
          if (!onInput(player, index, value)) return undefined;
          return orig.call(gm, player, index, value);
        };
        wrapped.__acWrapped = true;
        gm.simulateInput = wrapped;
      }
      ['quickSave', 'quickLoad', 'loadState', 'setCheat'].forEach(function (n) { guard(gm, n); });
      return true;
    }

    /** Keyboard events sent by the app's overlay land on document; EmulatorJS listens on its parent element.
     * Map them through the emulator's own control table straight into simulateInput (FR-096). */
    function injectKey(keyCode, down) {
      var emu = win.EJS_emulator;
      var gm = emu && emu.gameManager;
      if (!emu || !gm || !emu.controls) return 0;
      var hits = 0;
      state.overlay = true;
      try {
        for (var p = 0; p < 4; p++) {
          var map = emu.controls[p];
          if (!map) continue;
          for (var j = 0; j < 30; j++) {
            if (map[j] && Number(map[j].value) === keyCode) {
              gm.simulateInput(p, j, down ? 1 : 0);
              hits++;
            }
          }
        }
      } finally {
        state.overlay = false;
      }
      return hits;
    }

    function onDocKey(evt) {
      if (evt.isTrusted) {
        state.lastKeyPerf = env.perfNow();
        if (state.ended) {
          evt.stopImmediatePropagation && evt.stopImmediatePropagation();
          evt.preventDefault && evt.preventDefault();
        }
        return;
      }
      if (evt.__synthetic === true && evt.target === doc) {
        injectKey(Number(evt.keyCode), evt.type === 'keydown');
      }
    }

    /* ---------------- speed lockdown ---------------- */
    function enforceSpeed() {
      var emu = win.EJS_emulator;
      var gm = emu && emu.gameManager;
      if (!contest || !emu || !gm) return 0;
      var resets = 0;
      if (emu.isFastForward) {
        emu.isFastForward = false;
        if (typeof gm.toggleFastForward === 'function') gm.toggleFastForward(0);
        resets++;
      }
      if (emu.isSlowMotion) {
        emu.isSlowMotion = false;
        if (typeof gm.toggleSlowMotion === 'function') gm.toggleSlowMotion(0);
        resets++;
      }
      if (resets) {
        state.totals.speedResets += resets;
        post({ type: 'ac_speed_reset', count: resets, t: rel() });
      }
      return resets;
    }

    /* ---------------- touches ---------------- */
    function onTouch(evt) {
      if (state.ended) return; // after the end, taps reach nothing and are not evidence of play
      var list = evt.changedTouches || [];
      if (evt.type === 'touchstart') state.touchesDown += list.length;
      else state.touchesDown = Math.max(0, state.touchesDown - list.length);
      for (var n = 0; n < list.length && state.totals.touches < MAX_EVENTS; n++) {
        var t = list[n];
        state.totals.touches++;
        state.touchBuf.push({
          t: rel(),
          e: evt.type === 'touchstart' ? 's' : 'e',
          id: t.identifier,
          x: Math.round(t.clientX),
          y: Math.round(t.clientY),
          r: t.radiusX == null ? null : Math.round(t.radiusX * 10) / 10,
          f: t.force == null ? null : Math.round(t.force * 1000) / 1000,
          tr: evt.isTrusted ? 1 : 0,
        });
      }
    }

    /* ---------------- batching and samples ---------------- */
    function flush() {
      while (state.inputBuf.length) {
        post({ type: 'ac_input_batch', events: state.inputBuf.splice(0, MAX_BATCH), total: state.totals.inputs });
      }
      while (state.touchBuf.length) {
        post({ type: 'ac_touch_batch', events: state.touchBuf.splice(0, MAX_BATCH), total: state.totals.touches });
      }
    }

    function frameNum() {
      try {
        var gm = win.EJS_emulator && win.EJS_emulator.gameManager;
        if (gm && typeof gm.getFrameNum === 'function') return Number(gm.getFrameNum());
      } catch (e) {
        /* core not ready */
      }
      return null;
    }

    function frameSample() {
      if (state.ended) return;
      post({
        type: 'ac_frame',
        frame: frameNum(),
        raf: state.rafTicks,
        perf: Math.round(env.perfNow()),
        wall: env.now(),
        hidden: doc.hidden ? 1 : 0,
      });
    }

    function rafTick() {
      state.rafTicks++;
      env.requestAnimationFrame(rafTick);
    }

    function hello() {
      var canvas = doc.createElement ? doc.createElement('canvas') : null;
      var MR = win.MediaRecorder;
      post({
        type: 'ac_hello',
        pageVersion: PAGE_VERSION,
        ejsVersion: EJS_VERSION,
        platform: platform,
        contest: contest,
        virtualGamepad: virtualGamepad,
        wasm: typeof win.WebAssembly === 'object',
        captureStream: !!(canvas && typeof canvas.captureStream === 'function'),
        mediaRecorder: typeof MR === 'function',
        webm: typeof MR === 'function' && typeof MR.isTypeSupported === 'function' ? MR.isTypeSupported('video/webm') : false,
        mp4: typeof MR === 'function' && typeof MR.isTypeSupported === 'function' ? MR.isTypeSupported('video/mp4') : false,
        wrapped: !!(win.EJS_emulator && win.EJS_emulator.gameManager && win.EJS_emulator.gameManager.simulateInput && win.EJS_emulator.gameManager.simulateInput.__acWrapped),
        touchPoints: (win.navigator && win.navigator.maxTouchPoints) || 0,
      });
    }

    /* ---------------- screenshots (same contract as the website frame) ---------------- */
    function sendScreenshot(dataUrl) {
      var now = env.now();
      if (now - state.screenshotSentAt < SCREENSHOT_DEBOUNCE_MS) return false;
      if (!dataUrl || dataUrl.length < 500) return false;
      state.screenshotSentAt = now;
      post({ type: 'emulator_screenshot', data: dataUrl, index: state.screenshotIndex });
      return true;
    }

    function takeScreenshot() {
      try {
        var canvases = doc.querySelectorAll('canvas');
        var best = null;
        var bestPx = 0;
        for (var i = 0; i < canvases.length; i++) {
          var px = canvases[i].width * canvases[i].height;
          if (px > bestPx) { bestPx = px; best = canvases[i]; }
        }
        if (best && best.width >= 10 && best.height >= 10) return sendScreenshot(best.toDataURL('image/png'));
      } catch (e) {
        post({ type: 'ac_error', code: 'screenshot_failed', message: String(e && e.message || e).slice(0, 200) });
      }
      return false;
    }

    /* ---------------- session end ---------------- */
    function endSession() {
      if (state.ended) return;
      state.ended = true;
      flush();
      while (state.timers.length) env.clearInterval(state.timers.pop());
      var emu = win.EJS_emulator;
      // Freeze the frame directly: deterministic for every core, unlike sending a game's own pause key.
      state.injecting = true;
      try {
        if (emu && typeof emu.pause === 'function') emu.pause();
      } catch (e) {
        /* still take the screenshot */
      } finally {
        state.injecting = false;
      }
      stopRecording();
      post({
        type: 'ac_session_end',
        inputs: state.totals.inputs,
        touches: state.totals.touches,
        blocked: state.totals.blocked,
        speedResets: state.totals.speedResets,
        overlay: state.totals.overlay,
        frame: frameNum(),
        raf: state.rafTicks,
        perf: Math.round(env.perfNow()),
        wall: env.now(),
      });
    }

    /* ---------------- optional recording (rec=1) ---------------- */
    function startRecording() {
      if (params.get('rec') !== '1') return false;
      var MR = win.MediaRecorder;
      var canvas = doc.querySelector && doc.querySelector('#game canvas');
      if (typeof MR !== 'function' || !canvas || typeof canvas.captureStream !== 'function') {
        post({ type: 'ac_error', code: 'recording_unsupported', message: 'MediaRecorder or captureStream missing' });
        return false;
      }
      var mime = MR.isTypeSupported && MR.isTypeSupported('video/webm') ? 'video/webm' : 'video/mp4';
      try {
        var chunks = [];
        var rec = new MR(canvas.captureStream(10), { mimeType: mime, videoBitsPerSecond: 200000 });
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          var blob = new win.Blob(chunks, { type: mime });
          state.recording = blob;
          post({ type: 'ac_recording_ready', bytes: blob.size, mime: mime });
        };
        rec.start(5000);
        state.recorder = rec;
        return true;
      } catch (e) {
        post({ type: 'ac_error', code: 'recording_failed', message: String(e && e.message || e).slice(0, 200) });
        return false;
      }
    }

    function stopRecording() {
      if (state.recorder && state.recorder.state !== 'inactive') {
        try { state.recorder.stop(); } catch (e) { /* ignore */ }
      }
    }

    /* ---------------- commands (same contract as the website frame) ---------------- */
    function handleCommand(e) {
      var data = e && e.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (err) { return; }
      }
      if (!data || typeof data !== 'object') return;
      if (data.type === 'CAPTURE_SCREENSHOT') {
        state.screenshotIndex = data.index === 1 || data.index === 2 ? data.index : 3;
        takeScreenshot();
      } else if (data.type === 'END_SESSION_PAUSE') {
        state.screenshotIndex = 3;
        endSession();
        env.setTimeout(takeScreenshot, 2000);
      }
    }

    /* ---------------- game start ---------------- */
    function onGameStart() {
      var emu = win.EJS_emulator;
      wrapGameManager(emu && emu.gameManager);
      if (state.started) return;
      state.started = true;
      state.t0 = env.perfNow();
      enforceSpeed();
      post({ type: 'emulator_game_start' });
      state.timers.push(env.setInterval(flush, FLUSH_MS));
      state.timers.push(env.setInterval(frameSample, FRAME_SAMPLE_MS));
      state.timers.push(env.setInterval(enforceSpeed, WATCHDOG_MS));
      env.setTimeout(hello, 1500);
      startRecording();
    }

    /** EmulatorJS globals for this page. Contest mode is the default; mode=free unlocks the menus. */
    function ejsConfig() {
      var defaults = {
        'save-state-location': 'browser',
        fastForward: 'disabled',
        slowMotion: 'disabled',
        rewindEnabled: 'disabled',
        'virtual-gamepad': virtualGamepad ? 'enabled' : 'disabled',
      };
      return {
        EJS_pathtodata: EJS_DATA_PATH,
        EJS_startOnLoaded: false,
        EJS_disableLocalStorage: contest,
        EJS_defaultOptions: defaults,
        EJS_Buttons: {
          playPause: false, restart: false, mute: true, volume: true, fullscreen: true,
          settings: !contest, cacheManager: !contest, gamepad: !contest,
          saveState: false, loadState: false, quickSave: false, quickLoad: false,
          saveSavFiles: false, loadSavFiles: false, screenRecord: false, screenshot: false,
          cheat: false, netplay: false, exitEmulation: false, rightClick: false, contextMenu: false,
        },
      };
    }

    function install() {
      win.addEventListener('message', handleCommand);
      doc.addEventListener('message', handleCommand); // Android RN WebView posts on document
      doc.addEventListener('keydown', onDocKey, true);
      doc.addEventListener('keyup', onDocKey, true);
      doc.addEventListener('touchstart', onTouch, { capture: true, passive: true });
      doc.addEventListener('touchend', onTouch, { capture: true, passive: true });
      doc.addEventListener('touchcancel', onTouch, { capture: true, passive: true });
      var origGetGamepads = win.navigator && win.navigator.getGamepads ? win.navigator.getGamepads.bind(win.navigator) : null;
      if (origGetGamepads) {
        win.navigator.getGamepads = function () { return state.ended ? [] : origGetGamepads(); };
      }
      env.requestAnimationFrame(rafTick);
    }

    return {
      install: install,
      ejsConfig: ejsConfig,
      onGameStart: onGameStart,
      wrapGameManager: wrapGameManager,
      enforceSpeed: enforceSpeed,
      injectKey: injectKey,
      handleCommand: handleCommand,
      flush: flush,
      frameSample: frameSample,
      hello: hello,
      endSession: endSession,
      state: state,
      contest: contest,
      platform: platform,
    };
  }

  function sanitize(s, max) {
    return String(s).replace(/[^a-z0-9_-]/gi, '').slice(0, max);
  }

  /** Browser entry point, called by index.html. */
  function boot(win, doc) {
    var params = new win.URLSearchParams(win.location.search);
    var play = createPlay({
      window: win,
      document: doc,
      params: params,
      now: function () { return Date.now(); },
      perfNow: function () { return win.performance.now(); },
      setInterval: win.setInterval.bind(win),
      clearInterval: win.clearInterval.bind(win),
      setTimeout: win.setTimeout.bind(win),
      requestAnimationFrame: win.requestAnimationFrame.bind(win),
    });
    var gameEl = doc.getElementById('game');
    var rom = params.get('rom');
    var core = params.get('core');
    if (!rom || !core || !/^https:\/\//.test(rom)) {
      gameEl.innerHTML = '<div class="msg">No game specified.</div>';
      play.state.ended = true;
      return play;
    }
    var cfg = play.ejsConfig();
    for (var k in cfg) win[k] = cfg[k];
    win.EJS_player = '#game';
    win.EJS_core = core;
    win.EJS_color = '#563DE4';
    win.EJS_backgroundColor = '#0a0a0a';
    win.EJS_startButtonName = 'Play ' + String(params.get('title') || 'Game').slice(0, 60);
    win.EJS_screenshot = false;
    win.EJS_onScreenshot = function () {};
    var bios = params.get('bios');
    if (bios && /^https:\/\//.test(bios)) win.EJS_biosUrl = bios;
    win.EJS_onGameStart = play.onGameStart;
    play.install();

    gameEl.innerHTML = '<div class="msg">Loading…</div>';
    win.fetch(rom)
      .then(function (r) {
        if (!r.ok) throw new Error('ROM ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (buf) {
        gameEl.innerHTML = '';
        var fileName = params.get('fileName');
        if (fileName) win.EJS_gameName = fileName.replace(/\.[^.]+$/, '');
        win.EJS_gameUrl = new win.Uint8Array(buf);
        var s = doc.createElement('script');
        s.src = EJS_DATA_PATH + 'loader.js';
        s.onerror = function () { gameEl.innerHTML = '<div class="msg">Could not load the emulator.</div>'; };
        doc.body.appendChild(s);
      })
      .catch(function (err) {
        gameEl.innerHTML = '<div class="msg">Could not load the game.</div>';
        play.state.ended = true;
        win.parent.postMessage({ type: 'ac_error', code: 'rom_failed', message: String(err && err.message || err).slice(0, 200) }, '*');
      });
    return play;
  }

  var api = { createPlay: createPlay, boot: boot, PAGE_VERSION: PAGE_VERSION, EJS_VERSION: EJS_VERSION, EJS_DATA_PATH: EJS_DATA_PATH };
  root.ArcadePlay = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
