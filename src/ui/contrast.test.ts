// Traces to: FR-070, NFR-009 (contrast 4.5:1 for body text, plan 11.2)
import { contrastRatio } from './contrast';

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });

  it('is 1 for identical colours', () => {
    expect(contrastRatio('#12131E', '#12131E')).toBeCloseTo(1, 5);
  });

  it('does not depend on the order of the two colours', () => {
    expect(contrastRatio('#E2E1F1', '#12131E')).toBeCloseTo(contrastRatio('#12131E', '#E2E1F1'), 5);
  });

  it('shows the Stitch body text passes 4.5:1 on the page background', () => {
    expect(contrastRatio('#E2E1F1', '#12131E')).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['button label on primary blue', '#001C46', '#4D8EFF', 4.5],
    ['badge text on magenta', '#FFBAD3', '#AA0266', 4.5],
    ['secondary text on cards', '#C2C6D6', '#1E1F2A', 4.5],
    ['primary link text on page', '#ADC6FF', '#12131E', 4.5],
    ['success text on page', '#10B981', '#12131E', 4.5],
  ])('%s passes %s', (_name, fg, bg, min) => {
    expect(contrastRatio(fg as string, bg as string)).toBeGreaterThanOrEqual(min as number);
  });
});
