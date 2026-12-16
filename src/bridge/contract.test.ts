// Traces to: plan section 9 (contract fixtures), FR-050, FR-051, FR-030, FR-031
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parsePageMessage } from './messages';
import { harness } from './shimHarness';
import { FRAME_COMMANDS, FRAME_MESSAGES, FRAME_SOURCE_MARKERS, PNG_DATA_URL } from './fixtures/gameFrame';

describe('contract: real frame messages through the shim into the app parser', () => {
  it('a game start becomes a valid page:ready', () => {
    const h = harness();
    h.message(FRAME_MESSAGES.gameStart);
    const r = parsePageMessage(JSON.stringify(h.ofType('page:ready')[0]));
    expect(r.ok).toBe(true);
  });

  it.each([1, 2, 3] as const)('screenshot %i becomes a valid screenshot:captured', (index) => {
    const h = harness();
    h.message(FRAME_MESSAGES.screenshot(index));
    const r = parsePageMessage(JSON.stringify(h.ofType('screenshot:captured')[0]));
    expect(r.ok).toBe(true);
    if (r.ok && r.message.type === 'screenshot:captured') {
      expect(r.message.payload).toEqual({ index, dataUrl: PNG_DATA_URL });
    }
  });

  it('keyboard and gamepad events become valid input:observed counts with no key names', () => {
    const h = harness();
    h.message(FRAME_MESSAGES.keyboard);
    h.message(FRAME_MESSAGES.gamepad);
    h.frames(60, 1.1);
    const observed = h.ofType('input:observed');
    expect(observed.length).toBeGreaterThanOrEqual(2);
    for (const m of observed) expect(parsePageMessage(JSON.stringify(m)).ok).toBe(true);
    expect(JSON.stringify(h.posted)).not.toContain('KeyZ');
  });

  it('every message the shim emits in a full frame-mode run parses', () => {
    const h = harness();
    h.message(FRAME_MESSAGES.gameStart);
    h.frames(60, 3);
    h.touch();
    h.frames(60, 1.1);
    h.message(FRAME_MESSAGES.screenshot(1));
    for (const m of h.posted) {
      const r = parsePageMessage(JSON.stringify(m));
      expect({ type: m.type, ok: r.ok }).toEqual({ type: m.type, ok: true });
    }
  });

  it('app commands reach the frame in the shape the frame listens for', () => {
    const h = harness();
    const sent: unknown[] = [];
    h.listeners.message?.push((e: { data: unknown }) => sent.push(e.data));
    h.receive({ v: 1, type: 'screenshot:request', sessionId: 's1', ts: 1, payload: { index: 2 } });
    h.receive({ v: 1, type: 'session:end', sessionId: 's1', ts: 2, payload: { reason: 'completed' } });
    expect(sent).toEqual(expect.arrayContaining([FRAME_COMMANDS.capture(2), FRAME_COMMANDS.endPause]));
  });
});

describe('contract drift check against the website repo', () => {
  const webRoot = process.env.WEB_REPO_PATH ?? path.resolve(__dirname, '../../../../work-dev/arcade-champs-web-v2');
  const frame = path.join(webRoot, 'public', 'game-frame.html');
  const available = existsSync(frame);

  (available ? it : it.skip)('game-frame.html still contains every marker the app depends on', () => {
    const src = readFileSync(frame, 'utf8');
    for (const marker of FRAME_SOURCE_MARKERS) expect({ marker, found: src.includes(marker) }).toEqual({ marker, found: true });
  });
});
