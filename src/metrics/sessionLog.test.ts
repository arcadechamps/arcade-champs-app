// Traces to: FR-052, FR-053, FR-054, Constitution Art. VII.4 and X
import { createLogBuilder, SessionLogSchema } from './sessionLog';

const init = () => ({
  sessionId: '11111111-2222-3333-4444-555555555555',
  startedAt: 1_700_000_000_000,
  device: { model: 'Pixel 6a', osName: 'Android', osVersion: '15', totalMemory: 5_900_000_000, appVersion: '0.1.0', sdk: '58' },
  config: { mode: 'frame' as const, controlStage: 1 as const, metricsOn: true, gameSlug: 'outrun', core: 'mame2003_plus', durationSec: 900, baseUrl: 'https://play.example.com' },
});

describe('createLogBuilder', () => {
  it('collects samples and produces a valid log with a summary', () => {
    const b = createLogBuilder(init());
    b.setTiming({ tapToReadyMs: 3200 });
    b.setBattery({ startLevel: 0.9, startCharging: false, startPowerSaver: false });
    for (let i = 0; i < 10; i++) b.addFrame({ fps: 60, droppedFrames: 0, maxGapMs: 20 });
    b.addFrame({ fps: 20, droppedFrames: 40, maxGapMs: 1800 });
    b.addInputDelay(25);
    b.addFocusEvent({ t: 5000, event: 'focus_lost', appState: 'background' });
    b.addScreenshot({ index: 3, ok: true, attempts: 1, bytes: 1234, flaggedBlank: false, storagePath: 'u/s_3.png' });
    b.setScore({ reader: 12345 });
    b.setBattery({ endLevel: 0.85, endCharging: false, endPowerSaver: false });
    const log = b.finish('completed', 1_700_000_900_000);

    expect(SessionLogSchema.safeParse(log).success).toBe(true);
    expect(log.version).toBe(1);
    expect(log.endReason).toBe('completed');
    expect(log.frames).toHaveLength(11);
    expect(log.summary.stallsOver1s).toBe(1);
    expect(log.summary.batteryDeltaPct).toBeCloseTo(5, 5);
    expect(log.timing.tapToReadyMs).toBe(3200);
    expect(log.score.reader).toBe(12345);
  });

  it('keeps the page verdict and input counts for the anti-cheat audit', () => {
    const b = createLogBuilder(init());
    b.setVerdict({ status: 'suspected', reasons: ['burst'] });
    b.addInputObserved('overlay', 3);
    b.addInputObserved('overlay', 2);
    const log = b.finish('completed', 2);
    expect(log.verdict).toEqual({ status: 'suspected', reasons: ['burst'] });
    expect(log.inputObserved).toEqual({ overlay: 5 });
  });

  it('records errors and still finishes a valid log (Art. X.2)', () => {
    const b = createLogBuilder(init());
    b.addError({ t: 100, code: 'load_timeout', message: 'No ready signal in 20 s' });
    const log = b.finish('error', 1_700_000_000_500);
    expect(SessionLogSchema.safeParse(log).success).toBe(true);
    expect(log.errors).toHaveLength(1);
    expect(log.summary.avgFps).toBe(0);
  });

  it('ignores samples when metrics are off', () => {
    const b = createLogBuilder({ ...init(), config: { ...init().config, metricsOn: false } });
    b.addFrame({ fps: 60, droppedFrames: 0, maxGapMs: 20 });
    b.addInputDelay(10);
    expect(b.finish('completed', 1_700_000_001_000).frames).toHaveLength(0);
  });

  it('caps stored errors so a failure loop cannot grow the log without bound', () => {
    const b = createLogBuilder(init());
    for (let i = 0; i < 500; i++) b.addError({ t: i, code: 'x', message: 'm' });
    expect(b.finish('error', 1).errors.length).toBeLessThanOrEqual(100);
  });

  it('contains no personal or credential fields anywhere (Art. VII.4)', () => {
    const b = createLogBuilder(init());
    b.addScreenshot({ index: 3, ok: true, attempts: 1, bytes: 10, flaggedBlank: false, storagePath: 'abc/def_3.png' });
    const text = JSON.stringify(b.finish('completed', 2)).toLowerCase();
    for (const bad of ['email', 'password', 'token', 'refresh', 'authorization']) {
      expect(text).not.toContain(bad);
    }
  });
});

describe('SessionLogSchema', () => {
  it('rejects a log with the wrong version', () => {
    expect(SessionLogSchema.safeParse({ version: 2 }).success).toBe(false);
  });
});
