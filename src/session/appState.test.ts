// Traces to: FR-043, FR-044
import { focusEventFor, toBridgeState } from './appState';

describe('toBridgeState', () => {
  it('maps react native app states', () => {
    expect(toBridgeState('active')).toBe('active');
    expect(toBridgeState('inactive')).toBe('inactive');
    expect(toBridgeState('background')).toBe('background');
  });
  it('treats unknown states as inactive so focus is not wrongly credited', () => {
    expect(toBridgeState('unknown')).toBe('inactive');
    expect(toBridgeState('extension')).toBe('inactive');
  });
});

describe('focusEventFor', () => {
  it('only active is focused', () => {
    expect(focusEventFor('active')).toBe('focus_gained');
    expect(focusEventFor('inactive')).toBe('focus_lost');
    expect(focusEventFor('background')).toBe('focus_lost');
  });
});
