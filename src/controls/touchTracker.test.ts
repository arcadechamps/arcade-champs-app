// Traces to: FR-023 (at least three simultaneous touches), FR-021 (press and release)
import { getLayout } from './layouts';
import { placeButtons } from './placement';
import { createTouchTracker } from './touchTracker';

const placed = placeButtons(getLayout('arcade'), { width: 800, height: 360, insets: { top: 0, bottom: 0, left: 0, right: 0 } });
const c = (id: string) => {
  const p = placed.find((x) => x.id === id)!;
  return { x: p.cx, y: p.cy };
};

describe('touch tracker', () => {
  it('presses on touch start and releases on end', () => {
    const t = createTouchTracker(placed);
    expect(t.start(1, c('a').x, c('a').y)).toEqual({ press: ['a'], release: [] });
    expect(t.end(1)).toEqual({ press: [], release: ['a'] });
  });

  it('ignores touches on empty space', () => {
    const t = createTouchTracker(placed);
    expect(t.start(1, 400, 180)).toEqual({ press: [], release: [] });
    expect(t.end(1)).toEqual({ press: [], release: [] });
  });

  it('handles three simultaneous buttons', () => {
    const t = createTouchTracker(placed);
    const pressed: string[] = [];
    for (const [i, id] of ['right', 'a', 'b'].entries()) pressed.push(...t.start(i, c(id).x, c(id).y).press);
    expect(pressed).toEqual(['right', 'a', 'b']);
    expect(t.held().sort()).toEqual(['a', 'b', 'right']);
  });

  it('slides from one button to a neighbour: releases the old and presses the new', () => {
    const t = createTouchTracker(placed);
    t.start(1, c('left').x, c('left').y);
    const r = t.move(1, c('up').x, c('up').y);
    expect(r).toEqual({ press: ['up'], release: ['left'] });
  });

  it('does not repeat a press when a touch moves inside the same button', () => {
    const t = createTouchTracker(placed);
    t.start(1, c('a').x, c('a').y);
    expect(t.move(1, c('a').x + 3, c('a').y + 3)).toEqual({ press: [], release: [] });
  });

  it('releases when a touch slides off all buttons', () => {
    const t = createTouchTracker(placed);
    t.start(1, c('a').x, c('a').y);
    expect(t.move(1, 400, 180)).toEqual({ press: [], release: ['a'] });
  });

  it('releases the button only when the last finger on it lifts', () => {
    const t = createTouchTracker(placed);
    expect(t.start(1, c('a').x, c('a').y).press).toEqual(['a']);
    expect(t.start(2, c('a').x + 2, c('a').y).press).toEqual([]);
    expect(t.end(1).release).toEqual([]);
    expect(t.end(2).release).toEqual(['a']);
  });

  it('cancelAll releases everything (app goes to background, session ends)', () => {
    const t = createTouchTracker(placed);
    t.start(1, c('a').x, c('a').y);
    t.start(2, c('left').x, c('left').y);
    expect(t.cancelAll().release.sort()).toEqual(['a', 'left']);
    expect(t.held()).toEqual([]);
  });

  it('ignores moves and ends for unknown touches', () => {
    const t = createTouchTracker(placed);
    expect(t.move(9, 1, 1)).toEqual({ press: [], release: [] });
    expect(t.end(9)).toEqual({ press: [], release: [] });
  });
});
