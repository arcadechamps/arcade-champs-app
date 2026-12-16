// Implements: FR-021, FR-023. Offsets are in points from the zone anchor:
//   left zone   = bottom-left corner of the play area, dx to the right, dy up
//   right zone  = bottom-right corner, dx to the left, dy up
//   center zone = top centre, dx to the right of centre, dy down
import type { ButtonId, System } from './keymap';

export const MIN_HIT_SIZE = 44;
export const SYSTEMS: readonly System[] = ['arcade', 'nes', 'megadrive'] as const;

export type Zone = 'left' | 'right' | 'center';

export interface LayoutButton {
  id: ButtonId;
  label: string;
  zone: Zone;
  /** Centre of the button, in points from the zone anchor. */
  dx: number;
  dy: number;
  size: number;
}

export interface Layout {
  system: System;
  buttons: LayoutButton[];
}

const DPAD = (): LayoutButton[] => [
  { id: 'up', label: '▲', zone: 'left', dx: 96, dy: 136, size: 52 },
  { id: 'down', label: '▼', zone: 'left', dx: 96, dy: 40, size: 52 },
  { id: 'left', label: '◀', zone: 'left', dx: 44, dy: 88, size: 52 },
  { id: 'right', label: '▶', zone: 'left', dx: 148, dy: 88, size: 52 },
];

const SYSTEM_KEYS = (ids: ButtonId[]): LayoutButton[] =>
  ids.map((id, i) => ({
    id,
    label: id === 'coin' ? 'COIN' : id.toUpperCase(),
    zone: 'center' as const,
    dx: (i - (ids.length - 1) / 2) * 84,
    dy: 30,
    size: 48,
  }));

const extra = (id: ButtonId, dx: number, dy: number): LayoutButton => ({
  id, label: id.toUpperCase(), zone: 'right', dx, dy, size: 48,
});

const LAYOUTS: Record<System, Layout> = {
  arcade: {
    system: 'arcade',
    buttons: [
      ...DPAD(),
      { id: 'a', label: 'A', zone: 'right', dx: 60, dy: 96, size: 64 },
      { id: 'b', label: 'B', zone: 'right', dx: 140, dy: 60, size: 64 },
      extra('x1', 214, 60), extra('x2', 140, 130), extra('x3', 214, 124),
      ...SYSTEM_KEYS(['coin', 'start']),
    ],
  },
  nes: {
    system: 'nes',
    buttons: [
      ...DPAD(),
      { id: 'a', label: 'A', zone: 'right', dx: 60, dy: 96, size: 64 },
      { id: 'b', label: 'B', zone: 'right', dx: 140, dy: 60, size: 64 },
      extra('x1', 214, 60), extra('x2', 140, 130), extra('x3', 214, 124),
      ...SYSTEM_KEYS(['select', 'start']),
    ],
  },
  megadrive: {
    system: 'megadrive',
    buttons: [
      ...DPAD(),
      { id: 'a', label: 'A', zone: 'right', dx: 200, dy: 56, size: 60 },
      { id: 'b', label: 'B', zone: 'right', dx: 130, dy: 90, size: 60 },
      { id: 'c', label: 'C', zone: 'right', dx: 60, dy: 124, size: 60 },
      extra('x1', 270, 56), extra('x2', 200, 122), extra('x3', 130, 156),
      ...SYSTEM_KEYS(['select', 'start']),
    ],
  },
};

export function getLayout(system: System): Layout {
  return LAYOUTS[system];
}
