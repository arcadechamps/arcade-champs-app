// Implements: FR-021, FR-023. Turns a layout plus the screen size and safe-area insets into screen rectangles.
import type { Layout, Zone } from './layouts';
import type { ButtonId } from './keymap';

export interface PlayArea {
  width: number;
  height: number;
  insets: { top: number; bottom: number; left: number; right: number };
}

export interface PlacedButton {
  id: ButtonId;
  label: string;
  zone: Zone;
  cx: number;
  cy: number;
  size: number;
}

/** Extra reach around a button that still counts as a hit, in points. */
export const HIT_SLOP = 6;

export function placeButtons(layout: Layout, area: PlayArea): PlacedButton[] {
  const { width, height, insets } = area;
  return layout.buttons.map((b) => {
    let cx: number;
    let cy: number;
    if (b.zone === 'left') {
      cx = insets.left + b.dx;
      cy = height - insets.bottom - b.dy;
    } else if (b.zone === 'right') {
      cx = width - insets.right - b.dx;
      cy = height - insets.bottom - b.dy;
    } else {
      cx = width / 2 + b.dx;
      cy = insets.top + b.dy;
    }
    return { id: b.id, label: b.label, zone: b.zone, cx, cy, size: b.size };
  });
}

export function hitTest(buttons: readonly PlacedButton[], x: number, y: number): ButtonId | null {
  let best: { id: ButtonId; d: number } | null = null;
  for (const b of buttons) {
    const d = Math.hypot(x - b.cx, y - b.cy);
    if (d <= b.size / 2 + HIT_SLOP && (!best || d < best.d)) best = { id: b.id, d };
  }
  return best ? best.id : null;
}
