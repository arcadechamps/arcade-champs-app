// Traces to: FR-054 (recovered log after a crash or kill), Art. X.2
import { buildRecoveredLog, parseMarker, type ActiveMarker } from './recovery';
import { SessionLogSchema } from '@/metrics/sessionLog';

const marker: ActiveMarker = {
  sessionId: 's-1',
  startedAt: 1_700_000_000_000,
  device: { model: 'Pixel', osName: 'Android', osVersion: '15', totalMemory: null, appVersion: '0.1.0', sdk: '58' },
  config: { mode: 'frame', controlStage: 1, metricsOn: true, gameSlug: 'outrun', core: 'mame2003_plus', durationSec: 900, baseUrl: 'https://play.example.com' },
};

describe('buildRecoveredLog', () => {
  it('produces a valid log marked recovered with an explanatory error', () => {
    const log = buildRecoveredLog(marker, 1_700_000_100_000);
    expect(SessionLogSchema.safeParse(log).success).toBe(true);
    expect(log.endReason).toBe('recovered');
    expect(log.errors[0].code).toBe('recovered');
    expect(log.endedAt).toBe(1_700_000_100_000);
  });
});

describe('parseMarker', () => {
  it('returns null for missing or corrupt data', () => {
    expect(parseMarker(null)).toBeNull();
    expect(parseMarker('{oops')).toBeNull();
    expect(parseMarker('{"sessionId":1}')).toBeNull();
  });
  it('round trips a valid marker', () => {
    expect(parseMarker(JSON.stringify(marker))).toEqual(marker);
  });
});
