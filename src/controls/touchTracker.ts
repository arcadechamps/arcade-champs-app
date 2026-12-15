// Implements: FR-023. React Native's Pressable handles one finger at a time, so the overlay tracks raw
// touches itself and hit-tests them against the placed buttons.
import type { ButtonId } from './keymap';
import { hitTest, type PlacedButton } from './placement';

export interface TouchResult {
  press: ButtonId[];
  release: ButtonId[];
}

const none = (): TouchResult => ({ press: [], release: [] });

export function createTouchTracker(buttons: readonly PlacedButton[]) {
  const touches = new Map<number, ButtonId | null>();
  const holders = new Map<ButtonId, number>();

  function acquire(id: ButtonId, out: TouchResult) {
    const n = holders.get(id) ?? 0;
    holders.set(id, n + 1);
    if (n === 0) out.press.push(id);
  }
  function drop(id: ButtonId, out: TouchResult) {
    const n = holders.get(id) ?? 0;
    if (n <= 1) {
      holders.delete(id);
      if (n === 1) out.release.push(id);
    } else {
      holders.set(id, n - 1);
    }
  }

  return {
    start(touchId: number, x: number, y: number): TouchResult {
      const out = none();
      const id = hitTest(buttons, x, y);
      touches.set(touchId, id);
      if (id) acquire(id, out);
      return out;
    },
    move(touchId: number, x: number, y: number): TouchResult {
      const out = none();
      if (!touches.has(touchId)) return out;
      const prev = touches.get(touchId) ?? null;
      const next = hitTest(buttons, x, y);
      if (prev === next) return out;
      if (prev) drop(prev, out);
      if (next) acquire(next, out);
      touches.set(touchId, next);
      return out;
    },
    end(touchId: number): TouchResult {
      const out = none();
      if (!touches.has(touchId)) return out;
      const prev = touches.get(touchId) ?? null;
      touches.delete(touchId);
      if (prev) drop(prev, out);
      return out;
    },
    cancelAll(): TouchResult {
      const out = none();
      for (const id of holders.keys()) out.release.push(id);
      holders.clear();
      touches.clear();
      return out;
    },
    held(): ButtonId[] {
      return [...holders.keys()];
    },
  };
}

export type TouchTracker = ReturnType<typeof createTouchTracker>;
