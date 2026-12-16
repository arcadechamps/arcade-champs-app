// Implements: FR-022. Key labels follow the website's keymapping data (src/data/keymappings.ts there).
// The database keymapping is authoritative; the defaults below only cover games without one.

export type ButtonId = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'c' | 'start' | 'select' | 'coin' | 'x1' | 'x2' | 'x3';

/** Spare slots that carry a game's extra keys (for example Out Run's gear). */
export const EXTRA_SLOTS = ['x1', 'x2', 'x3'] as const;
export type System = 'arcade' | 'nes' | 'megadrive';

export interface KeyDescriptor {
  key: string;
  code: string;
  keyCode: number;
}

export interface ResolvedKeymap {
  buttons: Partial<Record<ButtonId, KeyDescriptor>>;
  actions: Partial<Record<ButtonId, string>>;
  extras: { label: string; key: KeyDescriptor }[];
}

export interface KeymapInput {
  slug: string;
  core: string;
  keymapping: unknown;
}

export function systemForCore(core: string): System | null {
  if (core === 'custom') return null;
  if (core === 'fceumm') return 'nes';
  if (core === 'segaMD') return 'megadrive';
  return 'arcade';
}

const NAMED: Record<string, KeyDescriptor> = {
  '↑': { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  '↓': { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  '←': { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  '→': { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  enter: { key: 'Enter', code: 'Enter', keyCode: 13 },
  shift: { key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
  space: { key: ' ', code: 'Space', keyCode: 32 },
  esc: { key: 'Escape', code: 'Escape', keyCode: 27 },
  escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  '/': { key: '/', code: 'Slash', keyCode: 191 },
};

const MOUSE = ['l-click', 'r-click', 'm-click', 'mouse'];

export function keyDescriptor(label: string | undefined | null): KeyDescriptor | undefined {
  if (label == null) return undefined;
  const t = label.trim();
  if (t === '' || t === '-' || MOUSE.includes(t.toLowerCase())) return undefined;
  const named = NAMED[t] ?? NAMED[t.toLowerCase()];
  if (named) return named;
  if (/^[a-z]$/i.test(t)) {
    const up = t.toUpperCase();
    return { key: t.toLowerCase(), code: `Key${up}`, keyCode: up.charCodeAt(0) };
  }
  if (/^[0-9]$/.test(t)) return { key: t, code: `Digit${t}`, keyCode: t.charCodeAt(0) };
  const f = /^F([1-9]|1[0-2])$/i.exec(t);
  if (f) return { key: `F${f[1]}`, code: `F${f[1]}`, keyCode: 111 + Number(f[1]) };
  return undefined;
}

type Labels = Partial<Record<ButtonId, string>>;
const ARROWS: Labels = { up: '↑', down: '↓', left: '←', right: '→' };
const DEFAULTS: Record<System, Labels> = {
  arcade: { ...ARROWS, a: 'Z', b: 'X', start: 'Enter', select: 'Shift', coin: '1' },
  nes: { ...ARROWS, a: 'X', b: 'Z', start: 'Enter', select: 'Shift' },
  megadrive: { ...ARROWS, a: 'Z', b: 'X', c: 'C', start: 'Enter', select: 'Shift' },
};

const DB_BUTTONS = ['up', 'down', 'left', 'right', 'a', 'b', 'start', 'select'] as const;

interface DbEntry { key?: unknown; action?: unknown }

export function resolveKeymap(input: KeymapInput): ResolvedKeymap {
  const system = systemForCore(input.core) ?? 'arcade';
  const labels: Labels = { ...DEFAULTS[system] };
  const actions: Partial<Record<ButtonId, string>> = {};
  const extras: ResolvedKeymap['extras'] = [];

  const db = input.keymapping && typeof input.keymapping === 'object' && !Array.isArray(input.keymapping)
    ? (input.keymapping as Record<string, unknown>)
    : null;

  if (db) {
    for (const id of DB_BUTTONS) {
      const entry = db[id] as DbEntry | undefined;
      if (!entry || typeof entry !== 'object') continue;
      if (typeof entry.key === 'string' && entry.key !== '') labels[id] = entry.key;
      if (typeof entry.action === 'string' && entry.action !== '') actions[id] = entry.action;
    }
    if (Array.isArray(db.extras)) {
      for (const e of db.extras as DbEntry[]) {
        if (!e || typeof e.key !== 'string') continue;
        const kd = keyDescriptor(e.key);
        if (!kd) continue;
        const label = typeof e.action === 'string' && e.action ? e.action : e.key;
        extras.push({ label, key: kd });
      }
    }
  }

  const buttons: ResolvedKeymap['buttons'] = {};
  (Object.keys(labels) as ButtonId[]).forEach((id) => {
    const kd = keyDescriptor(labels[id]);
    if (kd) buttons[id] = kd;
  });
  extras.slice(0, EXTRA_SLOTS.length).forEach((e, i) => {
    buttons[EXTRA_SLOTS[i]] = e.key;
    actions[EXTRA_SLOTS[i]] = e.label;
  });
  return { buttons, actions, extras };
}

/** Extras show a short form of their action name (for example "Shift Gear" becomes "GEAR"). */
export function faceLabel(id: ButtonId, fallback: string, keymap: ResolvedKeymap): string {
  if (!id.startsWith('x')) return fallback;
  const action = keymap.actions[id];
  if (!action) return fallback;
  const words = action.trim().split(/\s+/);
  return (words[words.length - 1] ?? action).slice(0, 5).toUpperCase();
}
