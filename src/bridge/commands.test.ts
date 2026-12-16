// Traces to: Constitution Art. VI.3, plan 3.2 (delivery)
import { buildCommandScript } from './commands';
import { buildAppMessage } from './messages';

describe('buildCommandScript', () => {
  it('produces a statement that calls the page receiver and returns true', () => {
    const msg = buildAppMessage('app:state', { state: 'active' }, { sessionId: 's1', ts: 1 });
    const script = buildCommandScript(msg);
    expect(script.startsWith('window.__AC&&window.__AC.receive(')).toBe(true);
    expect(script.endsWith(');true;')).toBe(true);
  });

  it('embeds the message as json that round-trips', () => {
    const msg = buildAppMessage('screenshot:request', { index: 2 }, { sessionId: 's1', ts: 1 });
    const script = buildCommandScript(msg);
    const json = script.slice('window.__AC&&window.__AC.receive('.length, -');true;'.length);
    expect(JSON.parse(json)).toEqual(msg);
  });

  it('escapes line separators so the script stays one statement', () => {
    const msg = buildAppMessage('session:start', { gameId: 'x\u2028y\u2029z', durationSec: 60 }, { sessionId: 's1', ts: 1 });
    const script = buildCommandScript(msg);
    expect(script).not.toMatch(/[\u2028\u2029]/);
    expect(script).not.toMatch(/\n/);
  });

  it('escapes closing script tags', () => {
    const msg = buildAppMessage('session:start', { gameId: '</script><script>alert(1)', durationSec: 60 }, { sessionId: 's1', ts: 1 });
    expect(buildCommandScript(msg)).not.toContain('</script>');
  });
});
