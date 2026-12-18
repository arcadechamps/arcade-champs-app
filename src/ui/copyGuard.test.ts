// Traces to: FR-070, FR-074, plan 11.3 and 11.6 (Art. II: no prize or money wording in Phase 1)
import { findForbiddenWords } from './copyGuard';

describe('findForbiddenWords', () => {
  it('passes neutral copy', () => {
    expect(findForbiddenWords('Browse free games and practise at your own pace.')).toEqual([]);
  });

  it('flags prize and money wording from the Stitch copy', () => {
    const found = findForbiddenWords('Real Prizes. Win $250 Amazon gift card. Entry Fee Free.');
    expect(found).toEqual(expect.arrayContaining(['prizes', 'win', '$', 'gift card', 'entry fee']));
  });

  it('matches whole words only, so "window" is not flagged', () => {
    expect(findForbiddenWords('Open the window')).toEqual([]);
  });

  it('is case insensitive and returns each term once', () => {
    expect(findForbiddenWords('PRIZE prize Prize')).toEqual(['prize']);
  });
});
