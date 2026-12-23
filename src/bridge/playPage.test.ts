// Traces to: FR-090 to FR-097 (play page lockdown and telemetry), FR-041, FR-042. Plan section 3.6.
// Drives play-page/play.js with fake browser objects and a fake EmulatorJS 4.2.3 game manager.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FRAME_COMMANDS, FRAME_SOURCE_MARKERS, PNG_DATA_URL } from './fixtures/gameFrame';
import { PLAY_PAGE_MESSAGE_TYPES } from './fixtures/playPage';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ArcadePlay = require('../../play-page/play.js');

type Posted = Record<string, any>;

function setup(query = '', opts: { controls?: Record<number, Record<number, { value: number }>> } = {}) {
  let wall = 1_700_000_000_000;
  let perf = 0;
  const posted: Posted[] = [];
  const intervals: { fn: () => void; ms: number }[] = [];
  const timeouts: { fn: () => void; ms: number }[] = [];
  const winListeners: Record<string, ((e: any) => void)[]> = {};
  const docListeners: Record<string, ((e: any) => void)[]> = {};
  const calls: [number, number, number][] = [];
  const saved: string[] = [];
  const cleared: number[] = [];

  const gm: any = {
    simulateInput: (p: number, i: number, v: number) => { calls.push([p, i, v]); },
    quickSave: () => { saved.push('save'); return true; },
    quickLoad: () => { saved.push('load'); },
    loadState: () => { saved.push('loadState'); },
    setCheat: () => { saved.push('cheat'); },
    toggleFastForward: jestFn(),
    toggleSlowMotion: jestFn(),
    getFrameNum: () => 1234,
  };
  const emu: any = {
    gameManager: gm,
    isFastForward: false,
    isSlowMotion: false,
    pause: jestFn(),
    controls: opts.controls ?? { 0: { 0: { value: 88 }, 3: { value: 13 } }, 1: {} },
  };
  const win: any = {
    EJS_emulator: emu,
    addEventListener: (t: string, f: any) => { (winListeners[t] ||= []).push(f); },
    navigator: { maxTouchPoints: 5, getGamepads: () => ['pad'] },
    WebAssembly: {},
  };
  win.parent = { postMessage: (m: Posted) => posted.push(m) };
  const canvas = { width: 320, height: 240, toDataURL: () => PNG_DATA_URL };
  const doc: any = {
    hidden: false,
    addEventListener: (t: string, f: any) => { (docListeners[t] ||= []).push(f); },
    querySelectorAll: () => [canvas],
    createElement: () => ({}),
  };
  const params = new URLSearchParams(query);
  const play = ArcadePlay.createPlay({
    window: win,
    document: doc,
    params,
    now: () => wall,
    perfNow: () => perf,
    setInterval: (fn: () => void, ms: number) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval: (id: number) => { cleared.push(id); },
    setTimeout: (fn: () => void, ms: number) => { timeouts.push({ fn, ms }); return timeouts.length; },
    requestAnimationFrame: () => 1,
  });
  play.install();

  return {
    play, gm, emu, win, doc, posted, calls, saved, intervals, timeouts, cleared,
    advance(ms: number) { perf += ms; wall += ms; },
    fireDoc(type: string, e: any) { (docListeners[type] || []).forEach((f) => f({ type, target: doc, ...e })); },
    fireWin(type: string, e: any) { (winListeners[type] || []).forEach((f) => f({ type, ...e })); },
    ofType(t: string) { return posted.filter((m) => m.type === t); },
    runTimeouts() { timeouts.splice(0).forEach((t) => t.fn()); },
  };
}

function jestFn() {
  const f: any = (...args: unknown[]) => { f.calls.push(args); };
  f.calls = [] as unknown[][];
  return f;
}

describe('play page: input path (FR-090, FR-041, PR-3)', () => {
  it('wraps simulateInput on game start and announces the start with the website frame message', () => {
    const s = setup();
    s.play.onGameStart();
    expect(s.gm.simulateInput.__acWrapped).toBe(true);
    expect(s.ofType('emulator_game_start')).toHaveLength(1);
  });

  it('counts one input per press edge, not per release or repeat', () => {
    const s = setup();
    s.play.onGameStart();
    s.gm.simulateInput(0, 8, 1);
    s.gm.simulateInput(0, 8, 1);
    s.gm.simulateInput(0, 8, 0);
    s.gm.simulateInput(0, 8, 1);
    s.play.flush();
    const batch = s.ofType('ac_input_batch')[0];
    expect(batch.total).toBe(2);
    expect(s.calls).toHaveLength(4);
  });

  it('labels a press made while a finger is down as touch', () => {
    const s = setup();
    s.play.onGameStart();
    s.fireDoc('touchstart', { changedTouches: [{ identifier: 1, clientX: 10, clientY: 20, radiusX: 12.34, force: 0.5 }], isTrusted: true });
    s.gm.simulateInput(0, 0, 1);
    s.play.flush();
    expect(s.ofType('ac_input_batch')[0].events[0].s).toBe('touch');
    expect(s.ofType('ac_touch_batch')[0].events[0]).toMatchObject({ e: 's', x: 10, y: 20, r: 12.3, f: 0.5, tr: 1 });
  });
});

describe('play page: contest lockdown (FR-091, FR-092)', () => {
  it.each([24, 25, 26, 27, 28, 29])('blocks special index %i in contest mode and reports it', (index) => {
    const s = setup();
    s.play.onGameStart();
    s.gm.simulateInput(0, index, 1);
    expect(s.calls).toHaveLength(0);
    expect(s.ofType('ac_blocked_input')[0]).toMatchObject({ index });
  });

  it('counts a held blocked key once, not once per key repeat (device test 21 Dec)', () => {
    const s = setup();
    s.play.onGameStart();
    for (let n = 0; n < 20; n++) s.gm.simulateInput(0, 24, 1);
    s.gm.simulateInput(0, 24, 0);
    s.gm.simulateInput(0, 24, 1);
    expect(s.ofType('ac_blocked_input')).toHaveLength(2);
    expect(s.calls).toHaveLength(0);
  });

  it('lets special indexes through in free mode', () => {
    const s = setup('mode=free');
    s.play.onGameStart();
    s.gm.simulateInput(0, 27, 1);
    expect(s.calls).toEqual([[0, 27, 1]]);
  });

  it('blocks direct quick save, quick load, load state and cheats in contest mode', () => {
    const s = setup();
    s.play.onGameStart();
    s.gm.quickSave('1');
    s.gm.quickLoad('1');
    s.gm.loadState('x');
    s.gm.setCheat(0, 1, 'code');
    expect(s.saved).toEqual([]);
    expect(s.ofType('ac_blocked_input')).toHaveLength(4);
  });

  it('switches fast forward and slow motion back off and counts the reset', () => {
    const s = setup();
    s.play.onGameStart();
    s.emu.isFastForward = true;
    s.emu.isSlowMotion = true;
    expect(s.play.enforceSpeed()).toBe(2);
    expect(s.emu.isFastForward).toBe(false);
    expect(s.gm.toggleFastForward.calls).toContainEqual([0]);
    expect(s.gm.toggleSlowMotion.calls).toContainEqual([0]);
    expect(s.ofType('ac_speed_reset')[0].count).toBe(2);
  });

  it('runs the speed watchdog every second, input flush every 500 ms and frame samples every 2 s', () => {
    const s = setup();
    s.play.onGameStart();
    expect(s.intervals.map((i) => i.ms).sort((a, b) => a - b)).toEqual([500, 1000, 2000]);
  });

  it('contest config disables saved settings, menus and the speed options; free mode keeps the menu', () => {
    const contest = setup().play.ejsConfig();
    expect(contest.EJS_disableLocalStorage).toBe(true);
    expect(contest.EJS_Buttons).toMatchObject({ settings: false, quickSave: false, quickLoad: false, cheat: false, rightClick: false });
    expect(contest.EJS_defaultOptions).toMatchObject({ fastForward: 'disabled', slowMotion: 'disabled', rewindEnabled: 'disabled' });
    expect(contest.EJS_pathtodata).toBe('https://cdn.emulatorjs.org/4.2.3/data/');
    const free = setup('mode=free').play.ejsConfig();
    expect(free.EJS_disableLocalStorage).toBe(false);
    expect(free.EJS_Buttons.settings).toBe(true);
  });

  it('vgamepad=0 asks EmulatorJS to hide its own touch gamepad (spec D8)', () => {
    expect(setup('vgamepad=0').play.ejsConfig().EJS_defaultOptions['virtual-gamepad']).toBe('disabled');
    expect(setup().play.ejsConfig().EJS_defaultOptions['virtual-gamepad']).toBe('enabled');
  });
});

describe('play page: end of session (FR-042, FR-031)', () => {
  it('pauses the emulator, drops every later input and returns screenshot 3 after 2 s', () => {
    const s = setup();
    s.play.onGameStart();
    s.fireWin('message', { data: FRAME_COMMANDS.endPause });
    expect(s.emu.pause.calls).toHaveLength(1);
    s.gm.simulateInput(0, 0, 1);
    expect(s.calls).toHaveLength(0);
    expect(s.ofType('ac_session_end')[0]).toMatchObject({ frame: 1234 });
    expect(s.timeouts.some((t) => t.ms === 2000)).toBe(true);
    s.advance(2000);
    s.runTimeouts();
    expect(s.ofType('emulator_screenshot')[0]).toMatchObject({ index: 3, data: PNG_DATA_URL });
  });

  it('stops recording touches and stops its timers after the end (device test 21 Dec)', () => {
    const s = setup();
    s.play.onGameStart();
    s.play.endSession();
    s.fireDoc('touchstart', { changedTouches: [{ identifier: 1, clientX: 1, clientY: 2 }], isTrusted: true });
    s.play.flush();
    expect(s.ofType('ac_touch_batch')).toHaveLength(0);
    expect(s.cleared.sort()).toEqual([1, 2, 3]);
  });

  it('blocks trusted keyboard events after the end', () => {
    const s = setup();
    s.play.onGameStart();
    s.play.endSession();
    const evt = { isTrusted: true, stopImmediatePropagation: jestFn(), preventDefault: jestFn() };
    s.fireDoc('keydown', evt);
    expect(evt.stopImmediatePropagation.calls).toHaveLength(1);
  });

  it('returns no gamepads after the end', () => {
    const s = setup();
    expect(s.win.navigator.getGamepads()).toEqual(['pad']);
    s.play.endSession();
    expect(s.win.navigator.getGamepads()).toEqual([]);
  });

  it('answers CAPTURE_SCREENSHOT with the same message shape as the website frame, debounced to 3 s', () => {
    const s = setup();
    s.play.onGameStart();
    s.fireWin('message', { data: FRAME_COMMANDS.capture(1) });
    s.fireWin('message', { data: FRAME_COMMANDS.capture(2) });
    expect(s.ofType('emulator_screenshot')).toHaveLength(1);
    s.advance(3000);
    s.fireWin('message', { data: JSON.stringify(FRAME_COMMANDS.capture(2)) });
    expect(s.ofType('emulator_screenshot').map((m) => m.index)).toEqual([1, 2]);
  });
});

describe('play page: overlay input (FR-096, ADR-007)', () => {
  it('maps a synthetic overlay key through the emulator control table into simulateInput', () => {
    const s = setup();
    s.play.onGameStart();
    s.fireDoc('keydown', { isTrusted: false, __synthetic: true, keyCode: 88 });
    s.fireDoc('keyup', { isTrusted: false, __synthetic: true, keyCode: 88 });
    expect(s.calls).toEqual([[0, 0, 1], [0, 0, 0]]);
    s.play.flush();
    expect(s.ofType('ac_input_batch')[0].events[0].s).toBe('overlay');
  });

  it('ignores untrusted key events that the overlay did not mark', () => {
    const s = setup();
    s.play.onGameStart();
    s.fireDoc('keydown', { isTrusted: false, keyCode: 88 });
    expect(s.calls).toHaveLength(0);
  });

  it('overlay presses are dropped after the end like any other input', () => {
    const s = setup();
    s.play.onGameStart();
    s.play.endSession();
    s.fireDoc('keydown', { isTrusted: false, __synthetic: true, keyCode: 88 });
    expect(s.calls).toHaveLength(0);
  });
});

describe('play page: telemetry shapes stay inside the contract (NFR-004)', () => {
  it('every message type the page posts is listed in the contract', () => {
    const s = setup('rec=0');
    s.play.onGameStart();
    s.fireDoc('touchstart', { changedTouches: [{ identifier: 1, clientX: 1, clientY: 2 }], isTrusted: true });
    s.gm.simulateInput(0, 0, 1);
    s.gm.simulateInput(0, 27, 1);
    s.emu.isFastForward = true;
    s.play.enforceSpeed();
    s.play.flush();
    s.play.frameSample();
    s.play.hello();
    s.fireWin('message', { data: FRAME_COMMANDS.capture(1) });
    s.play.endSession();
    for (const m of s.posted) expect(PLAY_PAGE_MESSAGE_TYPES).toContain(m.type);
  });

  it('caps a batch at 200 events and every batch message stays under 16 KB', () => {
    const s = setup();
    s.play.onGameStart();
    for (let n = 0; n < 450; n++) {
      s.gm.simulateInput(0, n % 2 === 0 ? 0 : 1, 1);
      s.gm.simulateInput(0, n % 2 === 0 ? 0 : 1, 0);
    }
    s.play.flush();
    const batches = s.ofType('ac_input_batch');
    expect(batches.map((b) => b.events.length)).toEqual([200, 200, 50]);
    for (const b of batches) expect(JSON.stringify(b).length).toBeLessThan(16 * 1024);
  });

  it('hello reports the page and EmulatorJS versions', () => {
    const s = setup();
    s.play.hello();
    expect(s.ofType('ac_hello')[0]).toMatchObject({ pageVersion: ArcadePlay.PAGE_VERSION, ejsVersion: '4.2.3', contest: true });
  });
});

describe('play page: contract markers (drift check, plan section 9)', () => {
  it('play.js keeps every behaviour marker the app shim depends on', () => {
    const src = readFileSync(path.resolve(__dirname, '../../play-page/play.js'), 'utf8');
    const markers = FRAME_SOURCE_MARKERS.filter((m) => !["type: 'keyboard-event'", "type: 'gamepad-event'"].includes(m));
    for (const marker of markers) expect({ marker, found: src.includes(marker) }).toEqual({ marker, found: true });
  });

  it('index.html loads the same play.js version the script declares', () => {
    const html = readFileSync(path.resolve(__dirname, '../../play-page/index.html'), 'utf8');
    expect(html).toContain(`play.js?v=${ArcadePlay.PAGE_VERSION}`);
    expect(html).not.toMatch(/googletagmanager|gtag\(/);
  });
});
