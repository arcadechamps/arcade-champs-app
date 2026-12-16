// Implements: plan 3.5 (SessionLog v1), FR-052 to FR-054, Art. VII.4 and X.
// The log never holds an email, name or token.
import { z } from 'zod';
import { summarise } from './stats';

const nullableNum = z.number().nullable();

export const SessionLogSchema = z.object({
  version: z.literal(1),
  sessionId: z.string(),
  startedAt: z.number(),
  endedAt: z.number(),
  endReason: z.enum(['completed', 'abandoned', 'error', 'recovered']),
  device: z.object({
    model: z.string(),
    osName: z.string(),
    osVersion: z.string(),
    totalMemory: nullableNum,
    webViewVersion: z.string().optional(),
    appVersion: z.string(),
    sdk: z.string(),
  }),
  config: z.object({
    mode: z.enum(['frame', 'hosted']),
    controlStage: z.union([z.literal(1), z.literal(2)]),
    metricsOn: z.boolean(),
    gameSlug: z.string(),
    core: z.string(),
    durationSec: z.number(),
    baseUrl: z.string(),
  }),
  timing: z.object({ tapToReadyMs: nullableNum, loadError: z.string().optional() }),
  battery: z.object({
    startLevel: nullableNum,
    endLevel: nullableNum,
    startCharging: z.boolean().nullable(),
    endCharging: z.boolean().nullable(),
    startPowerSaver: z.boolean().nullable(),
    endPowerSaver: z.boolean().nullable(),
  }),
  frames: z.array(z.number()),
  drops: z.array(z.number()),
  maxGaps: z.array(z.number()),
  inputDelays: z.array(z.number()),
  focusEvents: z.array(z.object({ t: z.number(), event: z.enum(['focus_lost', 'focus_gained']), appState: z.string() })),
  screenshots: z.array(
    z.object({
      index: z.number(),
      ok: z.boolean(),
      attempts: z.number(),
      bytes: z.number(),
      flaggedBlank: z.boolean(),
      storagePath: z.string().optional(),
      note: z.string().optional(),
    }),
  ),
  score: z.object({ reader: z.number().optional(), error: z.string().optional() }),
  verdict: z.object({ status: z.string(), reasons: z.array(z.string()) }).optional(),
  inputObserved: z.record(z.string(), z.number()),
  errors: z.array(z.object({ t: z.number(), code: z.string(), message: z.string() })),
  summary: z.object({
    avgFps: z.number(),
    p1LowFps: z.number(),
    stallsOver1s: z.number(),
    delayP50: z.number(),
    delayP95: z.number(),
    batteryDeltaPct: nullableNum,
  }),
});

export type SessionLog = z.infer<typeof SessionLogSchema>;
type Init = Pick<SessionLog, 'sessionId' | 'startedAt' | 'device' | 'config'>;

const MAX_ERRORS = 100;

export function createLogBuilder(init: Init) {
  const metricsOn = init.config.metricsOn;
  const frames: number[] = [];
  const drops: number[] = [];
  const maxGaps: number[] = [];
  const inputDelays: number[] = [];
  const focusEvents: SessionLog['focusEvents'] = [];
  const screenshots: SessionLog['screenshots'] = [];
  const errors: SessionLog['errors'] = [];
  const inputObserved: Record<string, number> = {};
  let timing: SessionLog['timing'] = { tapToReadyMs: null };
  let battery: SessionLog['battery'] = {
    startLevel: null, endLevel: null, startCharging: null, endCharging: null, startPowerSaver: null, endPowerSaver: null,
  };
  let score: SessionLog['score'] = {};
  let verdict: SessionLog['verdict'];

  return {
    addFrame(f: { fps: number; droppedFrames: number; maxGapMs: number }) {
      if (!metricsOn) return;
      frames.push(f.fps); drops.push(f.droppedFrames); maxGaps.push(f.maxGapMs);
    },
    addInputDelay(ms: number) { if (metricsOn) inputDelays.push(ms); },
    addFocusEvent(e: SessionLog['focusEvents'][number]) { focusEvents.push(e); },
    addScreenshot(s: SessionLog['screenshots'][number]) { screenshots.push(s); },
    addInputObserved(kind: string, count: number) { inputObserved[kind] = (inputObserved[kind] ?? 0) + count; },
    addError(e: SessionLog['errors'][number]) { if (errors.length < MAX_ERRORS) errors.push(e); },
    setTiming(t: Partial<SessionLog['timing']>) { timing = { ...timing, ...t }; },
    setBattery(b: Partial<SessionLog['battery']>) { battery = { ...battery, ...b }; },
    setScore(s: SessionLog['score']) { score = { ...score, ...s }; },
    setVerdict(v: NonNullable<SessionLog['verdict']>) { verdict = v; },
    finish(endReason: SessionLog['endReason'], endedAt: number): SessionLog {
      return {
        version: 1,
        sessionId: init.sessionId,
        startedAt: init.startedAt,
        endedAt,
        endReason,
        device: init.device,
        config: init.config,
        timing,
        battery,
        frames, drops, maxGaps, inputDelays,
        focusEvents, screenshots, score,
        ...(verdict ? { verdict } : {}),
        inputObserved,
        errors,
        summary: summarise({ fps: frames, maxGaps, inputDelays, batteryStart: battery.startLevel, batteryEnd: battery.endLevel }),
      };
    },
  };
}

export type LogBuilder = ReturnType<typeof createLogBuilder>;
