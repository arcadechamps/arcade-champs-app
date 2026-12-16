// Traces to: FR-033 (mirrors the website's normalisation)
import { normalizeScoreResponse } from './scoreReader';

describe('normalizeScoreResponse', () => {
  it('reads a plain number', () => expect(normalizeScoreResponse('12345')).toEqual({ score: 12345 }));
  it('reads a numeric json string', () => expect(normalizeScoreResponse('"500"')).toEqual({ score: 500 }));
  it('reads { score: n } and { score: "n" }', () => {
    expect(normalizeScoreResponse('{"score": 77}')).toEqual({ score: 77 });
    expect(normalizeScoreResponse('{"score": "88"}')).toEqual({ score: 88 });
  });
  it('returns score 0 with the message for non json', () => {
    expect(normalizeScoreResponse('could not read')).toEqual({ score: 0, message: 'could not read' });
  });
  it('returns score 0 for an empty body and for objects without a usable score', () => {
    expect(normalizeScoreResponse('')).toEqual({ score: 0 });
    expect(normalizeScoreResponse('{"foo":1}')).toEqual({ score: 0, foo: 1 });
  });
  it('rejects negative and non finite numbers as 0', () => {
    expect(normalizeScoreResponse('-5').score).toBe(0);
    expect(normalizeScoreResponse('{"score": null}').score).toBe(0);
  });
});
