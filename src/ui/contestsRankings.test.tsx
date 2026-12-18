// Traces to: NFR-009 (screen tests), plan 11.6. FR-074 (Contests visual only, entry disabled, no prize or money wording),
// FR-075 (Rankings visual only, clearly marked test data, no live read), FR-077 (four tabs in the bar).
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { findForbiddenWords } from '@/ui/copyGuard';
import { BottomNav } from '@/ui/BottomNav';
import Contests from '@/app/contests';
import Rankings from '@/app/rankings';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
// Rankings must not read live results (FR-075). Any call to the shared catalogue fails the test.
jest.mock('@/lib/catalogStore', () => ({
  useCatalog: () => {
    throw new Error('Rankings and Contests must not read live data in Phase 1');
  },
}));

type Node = { children?: (Node | string)[] | null } | string | null;
const collect = (n: Node | Node[]): string[] =>
  Array.isArray(n) ? n.flatMap(collect) : !n ? [] : typeof n === 'string' ? [n] : collect((n.children ?? []) as Node[]);
const allText = () => collect(screen.toJSON() as Node).join(' ');

beforeEach(() => jest.clearAllMocks());

describe('bottom bar', () => {
  it('shows exactly four tabs in order: Home, Free Play, Contests, Rankings', async () => {
    await render(<BottomNav active="home" />);
    const labels = screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel);
    expect(labels).toEqual(['Home', 'Free Play', 'Contests', 'Rankings']);
  });

  it('opens Contests and Rankings from the bar', async () => {
    await render(<BottomNav active="home" />);
    await fireEvent.press(screen.getByLabelText('Contests'));
    expect(router.replace).toHaveBeenLastCalledWith('/contests');
    await fireEvent.press(screen.getByLabelText('Rankings'));
    expect(router.replace).toHaveBeenLastCalledWith('/rankings');
  });
});

describe('contests', () => {
  it('shows the heading, test cards and a disabled entry action (FR-074)', async () => {
    await render(<Contests />);
    expect(screen.getByRole('header').props.children).toBe('Contests');
    const entries = screen.getAllByRole('button', { name: 'Not open yet' });
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) expect(e.props.accessibilityState.disabled).toBe(true);
  });

  it('does not navigate when the disabled entry is pressed', async () => {
    await render(<Contests />);
    const [first] = screen.getAllByRole('button', { name: 'Not open yet' });
    await fireEvent.press(first);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalledWith(expect.stringContaining('play'));
  });

  it('uses neutral copy: no prize, money or entry-fee wording (FR-074, plan 11.3)', async () => {
    await render(<Contests />);
    expect(findForbiddenWords(allText())).toEqual([]);
  });
});

describe('rankings', () => {
  it('is headed Rankings and marked as test data (FR-075)', async () => {
    await render(<Rankings />);
    expect(screen.getByRole('header').props.children).toBe('Rankings');
    expect(screen.getByText('TEST DATA')).toBeTruthy();
  });

  it('shows ranked rows from the fixture, in rank order', async () => {
    await render(<Rankings />);
    const text = allText();
    expect(text).toMatch(/#1/);
    expect(text).toMatch(/#2/);
    expect(text.indexOf('#1')).toBeLessThan(text.indexOf('#2'));
  });

  it('uses neutral copy (plan 11.3)', async () => {
    await render(<Rankings />);
    expect(findForbiddenWords(allText())).toEqual([]);
  });
});
