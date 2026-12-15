// Traces to: FR-054
import { logFileName, serialiseLog } from './export';

describe('logFileName', () => {
  it('is safe, sortable and unique-ish', () => {
    const name = logFileName({ sessionId: '11111111-2222-3333-4444-555555555555', startedAt: Date.UTC(2027, 0, 4, 9, 30, 5), config: { gameSlug: 'ultimate-mk-3' } });
    expect(name).toBe('session-ultimate-mk-3-20270104T093005Z-11111111.json');
  });
  it('strips unsafe characters from the slug', () => {
    const name = logFileName({ sessionId: 'abcdefgh-0', startedAt: 0, config: { gameSlug: '../../etc/passwd' } });
    expect(name).not.toMatch(/[\\/]/);
    expect(name.endsWith('.json')).toBe(true);
  });
});

describe('serialiseLog', () => {
  it('pretty prints json that parses back', () => {
    const text = serialiseLog({ a: 1 } as never);
    expect(JSON.parse(text)).toEqual({ a: 1 });
    expect(text).toContain('\n');
  });
});
