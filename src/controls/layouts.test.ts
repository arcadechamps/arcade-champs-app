// Traces to: FR-021, FR-023
import { getLayout, MIN_HIT_SIZE, SYSTEMS } from './layouts';

describe('layouts', () => {
  it('defines arcade, nes and megadrive', () => {
    expect([...SYSTEMS].sort()).toEqual(['arcade', 'megadrive', 'nes']);
  });

  it.each(SYSTEMS)('%s has a d-pad and the face buttons it needs', (system) => {
    const ids = getLayout(system).buttons.map((b) => b.id);
    for (const id of ['up', 'down', 'left', 'right', 'a', 'b', 'start']) expect(ids).toContain(id);
  });

  it('arcade has a coin button and megadrive has a c button', () => {
    expect(getLayout('arcade').buttons.map((b) => b.id)).toContain('coin');
    expect(getLayout('megadrive').buttons.map((b) => b.id)).toContain('c');
    expect(getLayout('nes').buttons.map((b) => b.id)).not.toContain('coin');
  });

  it.each(SYSTEMS)('%s buttons meet the 44pt minimum hit size', (system) => {
    for (const b of getLayout(system).buttons) expect(b.size).toBeGreaterThanOrEqual(MIN_HIT_SIZE);
    expect(MIN_HIT_SIZE).toBe(44);
  });

  it.each(SYSTEMS)('%s has unique button ids', (system) => {
    const ids = getLayout(system).buttons.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(SYSTEMS)('%s buttons in the same zone do not overlap', (system) => {
    const bs = getLayout(system).buttons;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        if (bs[i].zone !== bs[j].zone) continue;
        const dx = bs[i].dx - bs[j].dx;
        const dy = bs[i].dy - bs[j].dy;
        const minDist = (bs[i].size + bs[j].size) / 2;
        // touching is fine, overlapping is not (small tolerance)
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(minDist - 2);
      }
    }
  });

  it.each(SYSTEMS)('%s has spare buttons x1 to x3 in the right zone for game extras', (system) => {
    const bs = getLayout(system).buttons;
    for (const id of ['x1', 'x2', 'x3']) {
      const b = bs.find((x) => x.id === id);
      expect(b).toBeDefined();
      expect(b?.zone).toBe('right');
    }
  });

  it('keeps a zone usable at 360pt screen height', () => {
    for (const system of SYSTEMS) {
      for (const b of getLayout(system).buttons) {
        if (b.zone === 'center') continue;
        expect(b.dy + b.size / 2).toBeLessThanOrEqual(180);
      }
    }
  });
});
