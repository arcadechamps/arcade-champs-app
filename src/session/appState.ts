// Implements: FR-043. Only a fully active app counts as focused, as a visible, focused browser tab does.
export type BridgeAppState = 'active' | 'inactive' | 'background';

export function toBridgeState(state: string): BridgeAppState {
  if (state === 'active' || state === 'background') return state;
  return 'inactive';
}

export function focusEventFor(state: BridgeAppState): 'focus_gained' | 'focus_lost' {
  return state === 'active' ? 'focus_gained' : 'focus_lost';
}
