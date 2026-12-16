// Traces to: FR-022, plan 5 (ADR-007)
import { faceLabel, keyDescriptor, resolveKeymap, systemForCore } from './keymap';

describe('systemForCore', () => {
  it('maps the website cores to a layout system', () => {
    expect(systemForCore('fceumm')).toBe('nes');
    expect(systemForCore('segaMD')).toBe('megadrive');
    expect(systemForCore('mame2003_plus')).toBe('arcade');
  });
  it('falls back to arcade for unknown cores, and null for custom', () => {
    expect(systemForCore('something_new')).toBe('arcade');
    expect(systemForCore('custom')).toBeNull();
  });
});

describe('keyDescriptor', () => {
  it('maps arrows', () => {
    expect(keyDescriptor('↑')).toEqual({ key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 });
    expect(keyDescriptor('↓')).toEqual({ key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 });
    expect(keyDescriptor('←')).toEqual({ key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 });
    expect(keyDescriptor('→')).toEqual({ key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 });
  });
  it('maps letters, digits and named keys', () => {
    expect(keyDescriptor('Z')).toEqual({ key: 'z', code: 'KeyZ', keyCode: 90 });
    expect(keyDescriptor('x')).toEqual({ key: 'x', code: 'KeyX', keyCode: 88 });
    expect(keyDescriptor('1')).toEqual({ key: '1', code: 'Digit1', keyCode: 49 });
    expect(keyDescriptor('Enter')).toEqual({ key: 'Enter', code: 'Enter', keyCode: 13 });
    expect(keyDescriptor('Shift')).toEqual({ key: 'Shift', code: 'ShiftLeft', keyCode: 16 });
    expect(keyDescriptor('Space')).toEqual({ key: ' ', code: 'Space', keyCode: 32 });
    expect(keyDescriptor('Esc')).toEqual({ key: 'Escape', code: 'Escape', keyCode: 27 });
  });
  it('maps function keys', () => {
    expect(keyDescriptor('F2')).toEqual({ key: 'F2', code: 'F2', keyCode: 113 });
    expect(keyDescriptor('F13')).toBeUndefined();
  });
  it('returns undefined for unset, dash and mouse entries', () => {
    expect(keyDescriptor('')).toBeUndefined();
    expect(keyDescriptor('-')).toBeUndefined();
    expect(keyDescriptor('l-click')).toBeUndefined();
    expect(keyDescriptor(undefined)).toBeUndefined();
  });
});

describe('resolveKeymap', () => {
  it('uses core defaults when the game has no keymapping', () => {
    const km = resolveKeymap({ slug: 'outrun', core: 'mame2003_plus', keymapping: null });
    expect(km.buttons.a).toEqual({ key: 'z', code: 'KeyZ', keyCode: 90 });
    expect(km.buttons.b).toEqual({ key: 'x', code: 'KeyX', keyCode: 88 });
    expect(km.buttons.start).toEqual({ key: 'Enter', code: 'Enter', keyCode: 13 });
    expect(km.buttons.coin).toEqual({ key: '1', code: 'Digit1', keyCode: 49 });
  });

  it('uses nes defaults (a=X, b=Z) and omits buttons the system lacks', () => {
    const km = resolveKeymap({ slug: 'tetris', core: 'fceumm', keymapping: null });
    expect(km.buttons.a?.key).toBe('x');
    expect(km.buttons.b?.key).toBe('z');
    expect(km.buttons.coin).toBeUndefined();
  });

  it('lets the database keymapping override defaults', () => {
    const km = resolveKeymap({
      slug: 'outrun',
      core: 'mame2003_plus',
      keymapping: { a: { key: 'Space', action: 'Accelerate' }, b: { key: '', action: 'Brake' } },
    });
    expect(km.buttons.a?.key).toBe(' ');
    expect(km.buttons.b?.key).toBe('x'); // empty key keeps the default
    expect(km.actions.a).toBe('Accelerate');
  });

  it('turns database extras into extra buttons, dropping mouse entries', () => {
    const km = resolveKeymap({
      slug: 'outrun',
      core: 'mame2003_plus',
      keymapping: { extras: [{ key: 'A', action: 'Shift Gear' }, { key: 'l-click', action: 'Shoot' }] },
    });
    expect(km.extras).toEqual([{ label: 'Shift Gear', key: { key: 'a', code: 'KeyA', keyCode: 65 } }]);
  });

  it('exposes the first three extras as spare buttons x1 to x3 with their action names', () => {
    const km = resolveKeymap({
      slug: 'outrun',
      core: 'mame2003_plus',
      keymapping: { extras: [{ key: 'A', action: 'Shift Gear' }, { key: 'S', action: 'Boost' }, { key: 'D', action: 'Horn' }, { key: 'F', action: 'Fourth' }] },
    });
    expect(km.buttons.x1).toEqual({ key: 'a', code: 'KeyA', keyCode: 65 });
    expect(km.buttons.x3).toEqual({ key: 'd', code: 'KeyD', keyCode: 68 });
    expect(km.buttons).not.toHaveProperty('x4');
    expect(km.actions.x1).toBe('Shift Gear');
    expect(km.extras).toHaveLength(4);
  });

  it('has no spare buttons when the game has no extras', () => {
    const km = resolveKeymap({ slug: 'tetris', core: 'fceumm', keymapping: null });
    expect(km.buttons).not.toHaveProperty('x1');
  });

  it('tolerates a malformed keymapping value', () => {
    const km = resolveKeymap({ slug: 'x', core: 'fceumm', keymapping: 'oops' as unknown as null });
    expect(km.buttons.a?.key).toBe('x');
  });
});

describe('faceLabel', () => {
  const km = resolveKeymap({ slug: 'outrun', core: 'mame2003_plus', keymapping: { extras: [{ key: 'A', action: 'Shift Gear' }] } });
  it('keeps the layout label for normal buttons', () => {
    expect(faceLabel('a', 'A', km)).toBe('A');
  });
  it('shortens an extra action name to its last word', () => {
    expect(faceLabel('x1', 'X1', km)).toBe('GEAR');
  });
  it('falls back when the slot has no action', () => {
    expect(faceLabel('x2', 'X2', km)).toBe('X2');
  });
});
