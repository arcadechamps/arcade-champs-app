// Traces to: FR-024, FR-056, NFR-002
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetupCard } from './SetupCard';

const base = { stage: 1 as const, metricsOn: true };
const setup = async (over: Partial<Parameters<typeof SetupCard>[0]> = {}) => {
  const props = { title: 'Tetris', options: base, onChange: jest.fn(), onStart: jest.fn(), onExit: jest.fn(), scored: false, mode: 'frame' as const, ...over };
  await render(<SetupCard {...props} />);
  return props;
};

describe('SetupCard', () => {
  it('shows the game, the mode and that practice sessions are not uploaded', async () => {
    await setup();
    expect(screen.getByText('Tetris')).toBeTruthy();
    expect(screen.getByText(/frame mode · practice/)).toBeTruthy();
  });

  it('says when the session is a test contest session', async () => {
    await setup({ scored: true, mode: 'hosted' });
    expect(screen.getByText(/hosted mode · test contest session/)).toBeTruthy();
  });

  it('writes the chosen control stage into the options', async () => {
    const p = await setup();
    await fireEvent.press(screen.getByText('Stage 2: native overlay'));
    expect(p.onChange).toHaveBeenCalledWith({ stage: 2, metricsOn: true });
  });

  it('writes the metrics switch into the options', async () => {
    const p = await setup();
    await fireEvent(screen.getByRole('switch'), 'valueChange', false);
    expect(p.onChange).toHaveBeenCalledWith({ stage: 1, metricsOn: false });
  });

  it('starts and exits through the buttons', async () => {
    const p = await setup();
    await fireEvent.press(screen.getByText('Start session'));
    await fireEvent.press(screen.getByText('Back'));
    expect(p.onStart).toHaveBeenCalledTimes(1);
    expect(p.onExit).toHaveBeenCalledTimes(1);
  });
});
