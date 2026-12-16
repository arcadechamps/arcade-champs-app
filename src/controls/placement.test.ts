// Traces to: FR-021, FR-023 (safe areas, hit areas)
import { getLayout } from './layouts';
import { hitTest, placeButtons } from './placement';

const area = { width: 800, height: 360, insets: { top: 0, bottom: 0, left: 0, right: 0 } };

describe('placeButtons', () => {
  const placed = placeButtons(getLayout('arcade'), area);
  const byId = (id: string) => placed.find((p) => p.id === id)!;

  it('places left-zone buttons from the left edge and up from the bottom', () => {
    const left = byId('left');
    const up = byId('up');
    expect(left.cx).toBeLessThan(area.width / 2);
    expect(left.cy).toBeGreaterThan(area.height / 2);
    expect(up.cy).toBeLessThan(byId('down').cy);
  });

  it('places right-zone buttons from the right edge', () => {
    expect(byId('a').cx).toBeGreaterThan(area.width / 2);
  });

  it('places centre-zone buttons around the horizontal centre near the top', () => {
    const coin = byId('coin');
    const start = byId('start');
    expect(coin.cy).toBeLessThan(area.height / 3);
    expect((coin.cx + start.cx) / 2).toBeCloseTo(area.width / 2, 0);
  });

  it('respects safe-area insets', () => {
    const inset = { ...area, insets: { top: 20, bottom: 24, left: 44, right: 44 } };
    const p = placeButtons(getLayout('arcade'), inset);
    const l = p.find((x) => x.id === 'left')!;
    const a = p.find((x) => x.id === 'a')!;
    expect(l.cx - l.size / 2).toBeGreaterThanOrEqual(44);
    expect(a.cx + a.size / 2).toBeLessThanOrEqual(800 - 44);
    for (const b of p.filter((x) => x.zone !== 'center')) expect(b.cy + b.size / 2).toBeLessThanOrEqual(360 - 24);
    for (const b of p.filter((x) => x.zone === 'center')) expect(b.cy - b.size / 2).toBeGreaterThanOrEqual(20);
  });

  it('keeps every button fully on screen', () => {
    for (const sys of ['arcade', 'nes', 'megadrive'] as const) {
      for (const b of placeButtons(getLayout(sys), area)) {
        expect(b.cx - b.size / 2).toBeGreaterThanOrEqual(0);
        expect(b.cx + b.size / 2).toBeLessThanOrEqual(area.width);
        expect(b.cy - b.size / 2).toBeGreaterThanOrEqual(0);
        expect(b.cy + b.size / 2).toBeLessThanOrEqual(area.height);
      }
    }
  });
});

describe('hitTest', () => {
  const placed = placeButtons(getLayout('arcade'), area);
  it('finds the button under a point', () => {
    const a = placed.find((p) => p.id === 'a')!;
    expect(hitTest(placed, a.cx, a.cy)).toBe('a');
  });
  it('allows a small slop outside the visual edge', () => {
    const a = placed.find((p) => p.id === 'a')!;
    expect(hitTest(placed, a.cx + a.size / 2 + 4, a.cy)).toBe('a');
  });
  it('returns null on empty space', () => {
    expect(hitTest(placed, 400, 180)).toBeNull();
  });
  it('picks the nearest button when slop areas overlap', () => {
    const l = placed.find((p) => p.id === 'left')!;
    const u = placed.find((p) => p.id === 'up')!;
    const mx = (l.cx + u.cx) / 2 - 8;
    const my = (l.cy + u.cy) / 2 + 8;
    const hit = hitTest(placed, mx, my);
    expect(['left', 'up']).toContain(hit);
  });
});
