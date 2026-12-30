// Implements: FR-010 to FR-018, FR-030 to FR-034, FR-043, FR-044, FR-050 to FR-056 (orchestration only;
// all decisions that can be pure live in the tested modules it calls).
import type { Session } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import type { File } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { AppState } from 'react-native';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { buildAllowedOrigins, isAllowedUrl } from '@/bridge/allowlist';
import { buildCommandScript } from '@/bridge/commands';
import { buildAppMessage, parsePageMessage, type AppMessageType, type PageMessage } from '@/bridge/messages';
import { buildSessionInjection } from '@/bridge/sessionInjection';
import { buildShim } from '@/bridge/shim';
import { buildPlayUrl, projectRefFromUrl } from '@/bridge/url';
import { getEnv } from '@/lib/env';
import { biosFor, nativeFpsFor, type Game } from '@/lib/games';
import { ownGameFor } from '@/lib/ownGames';
import { supabase } from '@/lib/supabase';
import { readBattery, readDevice } from '@/metrics/deviceInfo';
import { saveLog } from '@/metrics/saveLog';
import { createLogBuilder, type LogBuilder, type SessionLog } from '@/metrics/sessionLog';
import { evaluatePassMarks, type PassMarkResult } from '@/metrics/stats';
import { focusEventFor, toBridgeState } from '@/session/appState';
import { clearMarker, writeMarker } from '@/session/recoveryStore';
import { buildSchedule, dueActions, remainingSeconds, type ScheduleItem } from '@/session/schedule';
import { assessScreenshot } from '@/session/screenshots';
import { createSessionRow, finishSessionRow, readScore, uploadScreenshotWithRetry } from '@/session/sessionApi';

export type Phase = 'setup' | 'loading' | 'playing' | 'ending' | 'summary' | 'error';
export interface RunOptions {
  stage: 1 | 2;
  metricsOn: boolean;
}
export interface PlayResult {
  log: SessionLog;
  file: File | null;
  marks: PassMarkResult[];
  finalShot: string | null;
}

const LOAD_TIMEOUT_MS = 20_000;
const FINAL_SHOT_TIMEOUT_MS = 20_000;

interface Run {
  sessionId: string;
  startedAt: number;
  playStartMs: number | null;
  loadStartMs: number;
  builder: LogBuilder;
  schedule: ScheduleItem[];
  fired: Set<number>;
  appState: string;
  scored: boolean;
  finalShot: string | null;
  finishing: boolean;
  ended: boolean;
  options: RunOptions;
}

export type WebViewRef = RefObject<ComponentRef<typeof WebView> | null>;

export function usePlaySession(game: Game | null, session: Session | null, webRef: WebViewRef) {
  const env = getEnv();
  const gameTitle = game?.title ?? '';
  const runRef = useRef<Run | null>(null);
  const timers = useRef<{ load?: ReturnType<typeof setTimeout>; final?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setInterval> }>({});

  const [phase, setPhase] = useState<Phase>('setup');
  const [options, setOptions] = useState<RunOptions>({ stage: 1, metricsOn: true });
  const [runKey, setRunKey] = useState(0);
  const [remaining, setRemaining] = useState(env.sessionSeconds);
  const [liveFps, setLiveFps] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlayResult | null>(null);
  const [ending, setEnding] = useState(false);

  const allowed = useMemo(() => buildAllowedOrigins({ playBaseUrl: env.playBaseUrl, supabaseUrl: env.supabaseUrl }), [env]);

  const url = useMemo(() => {
    if (!game) return null;
    try {
      return buildPlayUrl(
        env.playMode,
        { playBaseUrl: env.playBaseUrl, supabaseUrl: env.supabaseUrl },
        { slug: game.slug, title: game.title, core: game.core, rom_path: game.rom_path, bios: biosFor(game.slug) },
        env.testContestId,
        { virtualGamepad: options.stage === 1 },
      );
    } catch {
      return null;
    }
  }, [env, game, options.stage]);

  const injectedBefore = useMemo(() => {
    const shim = buildShim({ mode: env.playMode, metrics: options.metricsOn, ownGame: !!game && ownGameFor(game) !== null });
    if (env.playMode === 'hosted' && session) {
      return buildSessionInjection(session, projectRefFromUrl(env.supabaseUrl)) + '\n' + shim;
    }
    return shim;
  }, [env, game, options.metricsOn, session]);

  const clearTimers = () => {
    clearTimeout(timers.current.load);
    clearTimeout(timers.current.final);
    clearInterval(timers.current.tick);
  };

  const send = useCallback(<K extends AppMessageType>(type: K, payload: Parameters<typeof buildAppMessage<K>>[1]) => {
    const run = runRef.current;
    if (!run) return;
    const msg = buildAppMessage(type, payload, { sessionId: run.sessionId, ts: Date.now() });
    webRef.current?.injectJavaScript(buildCommandScript(msg));
  }, [webRef]);

  const finish = useCallback(async (reason: SessionLog['endReason']) => {
    const run = runRef.current;
    if (!run || run.finishing) return;
    run.finishing = true;
    clearTimers();
    try {
      const b = await readBattery();
      run.builder.setBattery({ endLevel: b.level, endCharging: b.charging, endPowerSaver: b.powerSaver });
      const log = run.builder.finish(reason, Date.now());
      let file: File | null = null;
      try {
        file = saveLog(log);
      } catch (e) {
        log.errors.push({ t: Date.now() - run.startedAt, code: 'save_failed', message: String(e) });
      }
      if (run.scored && env.playMode === 'frame') {
        void finishSessionRow(run.sessionId, reason === 'completed' ? 'completed' : 'abandoned', log.score.reader).catch(() => undefined);
      }
      await clearMarker();
      const marks = evaluatePassMarks(
        log.summary,
        { nativeFps: nativeFpsFor(log.config.core), tapToReadyMs: log.timing.tapToReadyMs },
        { inputSamples: log.inputDelays.length, frameSamples: log.frames.length },
      );
      setResult({ log, file, marks, finalShot: run.finalShot });
      setPhase('summary');
    } catch (e) {
      setError(String(e));
      setPhase('error');
    }
  }, [env.playMode]);

  const handleCaptured = useCallback(async (index: 1 | 2 | 3, dataUrl: string) => {
    const run = runRef.current;
    if (!run) return;
    const a = assessScreenshot(dataUrl);
    let ok = true;
    let attempts = 0;
    let path: string | undefined;
    if (run.scored && env.playMode === 'frame') {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        ok = false;
        run.builder.addError({ t: Date.now() - run.startedAt, code: 'no_token', message: 'No access token for upload' });
      } else {
        const r = await uploadScreenshotWithRetry({ sessionId: run.sessionId, index, dataUrl, accessToken: token });
        ok = r.ok;
        attempts = r.attempts;
        path = r.value || undefined;
        r.errors.forEach((m) => run.builder.addError({ t: Date.now() - run.startedAt, code: 'upload_failed', message: m }));
      }
    }
    run.builder.addScreenshot({ index, ok, attempts, bytes: a.bytes, flaggedBlank: a.flaggedBlank, storagePath: path, note: a.reason });
    if (index === 3) {
      clearTimeout(timers.current.final);
      run.finalShot = dataUrl;
      if (env.scoreReaderUrl && env.playMode === 'frame') {
        try {
          const s = await readScore({ dataUrl, gameName: gameTitle });
          run.builder.setScore({ reader: s.score });
        } catch (e) {
          run.builder.setScore({ error: e instanceof Error ? e.message : String(e) });
        }
      }
      await finish('completed');
    }
  }, [env, finish, gameTitle]);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    const run = runRef.current;
    if (!run) return;
    const parsed = parsePageMessage(e.nativeEvent.data);
    if (!parsed.ok) {
      run.builder.addError({ t: Date.now() - run.startedAt, code: 'bad_message', message: parsed.error.slice(0, 200) });
      return;
    }
    const m: PageMessage = parsed.message;
    const t = Date.now() - run.startedAt;
    switch (m.type) {
      case 'page:ready': {
        if (run.playStartMs !== null) return;
        clearTimeout(timers.current.load);
        run.playStartMs = Date.now();
        run.builder.setTiming({ tapToReadyMs: run.playStartMs - run.loadStartMs });
        run.schedule = buildSchedule(env.sessionSeconds);
        send('session:start', { gameId: game?.id ?? '', contestId: env.testContestId, durationSec: env.sessionSeconds });
        send('config:set', { metrics: run.options.metricsOn });
        setPhase('playing');
        break;
      }
      case 'metrics:frame':
        run.builder.addFrame(m.payload);
        setLiveFps(m.payload.fps);
        break;
      case 'metrics:input':
        run.builder.addInputDelay(m.payload.delayMs);
        break;
      case 'screenshot:captured':
        void handleCaptured(m.payload.index, m.payload.dataUrl);
        break;
      case 'screenshot:taken':
        run.builder.addScreenshot({ index: m.payload.index, ok: true, attempts: 0, bytes: 0, flaggedBlank: false, storagePath: m.payload.storagePath, note: 'uploaded by page' });
        if (m.payload.index === 3) {
          clearTimeout(timers.current.final);
          void finish('completed');
        }
        break;
      case 'anticheat:focus':
        run.builder.addFocusEvent({ t, event: m.payload.event, appState: 'page-observed' });
        break;
      case 'anticheat:verdict':
        run.builder.setVerdict(m.payload);
        break;
      case 'input:observed':
        run.builder.addInputObserved(m.payload.kind, m.payload.count);
        break;
      case 'error':
        run.builder.addError({ t, code: m.payload.code, message: m.payload.message });
        break;
    }
  }, [env, game?.id, handleCaptured, finish, send]);

  /** Phase 1 start: creates the run, the session row (frame mode) and the marker, then loads the page. */
  const start = useCallback(async () => {
    if (!game) return;
    clearTimers();
    setError(null);
    setResult(null);
    setLiveFps(null);
    setEnding(false);
    if (!url) {
      setError(`This game cannot be played in the ${env.playMode} player (missing rom or custom core).`);
      setPhase('error');
      return;
    }
    // FR-004: no signed-in user means practice only (no session row, no upload).
    const scored = !!env.testContestId && !!session;
    const sessionId = Crypto.randomUUID();
    const startedAt = Date.now();
    const builder = createLogBuilder({
      sessionId,
      startedAt,
      device: readDevice(),
      config: {
        mode: env.playMode,
        controlStage: options.stage,
        metricsOn: options.metricsOn,
        gameSlug: game.slug,
        core: game.core,
        durationSec: env.sessionSeconds,
        baseUrl: env.playBaseUrl,
      },
    });
    const b = await readBattery();
    builder.setBattery({ startLevel: b.level, startCharging: b.charging, startPowerSaver: b.powerSaver });
    if (!scored) {
      builder.addError({ t: 0, code: 'practice_mode', message: 'Practice session (no sign-in or no test contest): no session row, no upload. Measurement only.' });
    }
    runRef.current = {
      sessionId, startedAt, playStartMs: null, loadStartMs: Date.now(), builder,
      schedule: [], fired: new Set(), appState: 'active', scored, finalShot: null, finishing: false, ended: false, options,
    };
    try {
      await writeMarker({ sessionId, startedAt, device: readDevice(), config: { mode: env.playMode, controlStage: options.stage, metricsOn: options.metricsOn, gameSlug: game.slug, core: game.core, durationSec: env.sessionSeconds, baseUrl: env.playBaseUrl } });
      if (scored && session && env.playMode === 'frame') {
        await createSessionRow({ sessionId, userId: session.user.id, contestId: env.testContestId!, gameId: game.id, durationSec: env.sessionSeconds });
      }
    } catch (e) {
      builder.addError({ t: 0, code: 'session_create_failed', message: e instanceof Error ? e.message : String(e) });
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
      await finish('error');
      return;
    }
    runRef.current.loadStartMs = Date.now();
    setRemaining(env.sessionSeconds);
    setRunKey((k) => k + 1);
    setPhase('loading');
    timers.current.load = setTimeout(() => {
      const run = runRef.current;
      if (!run || run.playStartMs !== null) return;
      run.builder.setTiming({ loadError: 'no ready signal in 20 s' });
      run.builder.addError({ t: Date.now() - run.startedAt, code: 'load_timeout', message: 'No ready signal within 20 s' });
      setError('The game did not become ready within 20 seconds.');
      setPhase('error');
    }, LOAD_TIMEOUT_MS);
  }, [env, finish, game, options, session, url]);

  /** Countdown, screenshot schedule and the end of the session (FR-016, FR-031). */
  useEffect(() => {
    if (phase !== 'playing') return;
    const t = timers.current;
    t.tick = setInterval(() => {
      const run = runRef.current;
      if (!run || run.playStartMs === null || run.ended) return;
      const rem = remainingSeconds(run.playStartMs, env.sessionSeconds, Date.now());
      setRemaining(rem);
      for (const item of dueActions(run.schedule, rem, run.fired)) {
        run.fired.add(item.index);
        if (item.index < 3) {
          if (env.playMode === 'frame') send('screenshot:request', { index: item.index as 1 | 2 });
        } else {
          run.ended = true;
          setEnding(true);
          setPhase('ending');
          send('session:end', { reason: 'completed' });
          timers.current.final = setTimeout(() => {
            run.builder.addError({ t: Date.now() - run.startedAt, code: 'final_screenshot_timeout', message: 'No final screenshot within 20 s' });
            void finish('error');
          }, FINAL_SHOT_TIMEOUT_MS);
        }
      }
    }, 500);
    return () => clearInterval(t.tick);
  }, [phase, env, send, finish]);

  /** FR-043, FR-044: tell the page about app state and log the app-side focus event. */
  useEffect(() => {
    if (phase !== 'loading' && phase !== 'playing' && phase !== 'ending') return;
    const sub = AppState.addEventListener('change', (next) => {
      const run = runRef.current;
      if (!run) return;
      run.appState = next;
      const state = toBridgeState(next);
      run.builder.addFocusEvent({ t: Date.now() - run.startedAt, event: focusEventFor(state), appState: next });
      send('app:state', { state });
    });
    return () => sub.remove();
  }, [phase, send]);

  useEffect(() => {
    const t = timers.current;
    return () => {
      clearTimeout(t.load);
      clearTimeout(t.final);
      clearInterval(t.tick);
    };
  }, []);

  const shouldStart = useCallback((req: ShouldStartLoadRequest) => {
    if (req.isTopFrame === false) return true;
    const ok = isAllowedUrl(req.url, allowed);
    if (!ok) runRef.current?.builder.addError({ t: Date.now() - (runRef.current?.startedAt ?? Date.now()), code: 'nav_blocked', message: req.url.slice(0, 200) });
    return ok;
  }, [allowed]);

  const logError = useCallback((code: string, message: string) => {
    const run = runRef.current;
    if (run) run.builder.addError({ t: Date.now() - run.startedAt, code, message: message.slice(0, 300) });
  }, []);

  const exit = useCallback(async () => {
    await finish('abandoned');
  }, [finish]);

  return {
    phase, options, setOptions, runKey, remaining, liveFps, error, result, ending,
    url, injectedBefore, start, onMessage, shouldStart, logError, exit, send,
    scored: !!env.testContestId && !!session,
  };
}
