// Traces to: FR-054, FR-055, FR-033, NFR-002
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createLogBuilder } from '@/metrics/sessionLog';
import { evaluatePassMarks } from '@/metrics/stats';
import { SummaryCard } from './SummaryCard';
import type { PlayResult } from './usePlaySession';

function result(fps: number, extra?: (b: ReturnType<typeof createLogBuilder>) => void): PlayResult {
  const b = createLogBuilder({
    sessionId: 's1',
    startedAt: 1,
    device: { model: 'Pixel', osName: 'Android', osVersion: '15', totalMemory: 1, appVersion: '0.1.0', sdk: '58' },
    config: { mode: 'frame', controlStage: 2, metricsOn: true, gameSlug: 'tetris', core: 'fceumm', durationSec: 900, baseUrl: 'https://x.test' },
  });
  b.setTiming({ tapToReadyMs: 2500 });
  for (let i = 0; i < 20; i++) b.addFrame({ fps, droppedFrames: 0, maxGapMs: 20 });
  b.addInputDelay(30);
  extra?.(b);
  const log = b.finish('completed', 2);
  return { log, file: null, marks: evaluatePassMarks(log.summary, { nativeFps: 60, tapToReadyMs: 2500 }), finalShot: null };
}

describe('SummaryCard', () => {
  it('shows the headline numbers and a passing frame-rate mark', async () => {
    await render(<SummaryCard result={result(60)} onShare={jest.fn()} onDone={jest.fn()} />);
    expect(screen.getByText('Session completed')).toBeTruthy();
    expect(screen.getAllByText('60.0')).toHaveLength(2); // average and 1% low
    expect(screen.getByText(/PM-1 Frame rate: PASS/)).toBeTruthy();
    expect(screen.getByText(/tetris · frame · stage 2 · 20 frame samples/)).toBeTruthy();
  });

  it('marks a slow run as failing PM-1', async () => {
    await render(<SummaryCard result={result(30)} onShare={jest.fn()} onDone={jest.fn()} />);
    expect(screen.getByText(/PM-1 Frame rate: FAIL/)).toBeTruthy();
  });

  it('warns about blank screenshots and logged errors', async () => {
    const r = result(60, (b) => {
      b.addScreenshot({ index: 2, ok: true, attempts: 1, bytes: 10, flaggedBlank: true });
      b.addError({ t: 1, code: 'upload_failed', message: 'boom' });
    });
    await render(<SummaryCard result={r} onShare={jest.fn()} onDone={jest.fn()} />);
    expect(screen.getByText(/Blank or suspect screenshots: 2/)).toBeTruthy();
    expect(screen.getByText(/1 error\(s\) logged, first: upload_failed boom/)).toBeTruthy();
  });

  it('says the file was not saved when there is none, and wires share and done', async () => {
    const onShare = jest.fn();
    const onDone = jest.fn();
    await render(<SummaryCard result={result(60)} onShare={onShare} onDone={onDone} />);
    expect(screen.getByText(/Saved as not saved/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Share log file'));
    await fireEvent.press(screen.getByText('Done'));
    expect(onShare).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
