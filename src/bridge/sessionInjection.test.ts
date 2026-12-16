// Traces to: FR-012, plan ADR-003
import { buildSessionInjection } from './sessionInjection';

const session = { access_token: 'a.b.c', refresh_token: 'r', expires_at: 1_900_000_000, token_type: 'bearer', user: { id: 'u1' } };

function run(script: string) {
  const calls: [string, string][] = [];
  const localStorage = { setItem: (k: string, v: string) => calls.push([k, v]) };
  const result = new Function('localStorage', 'window', script)(localStorage, { localStorage });
  return { calls, result };
}

describe('buildSessionInjection', () => {
  it('writes the session under the supabase storage key for the project', () => {
    const { calls } = run(buildSessionInjection(session, 'abcd1234'));
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('sb-abcd1234-auth-token');
  });

  it('stores json that round-trips the session', () => {
    const { calls } = run(buildSessionInjection(session, 'abcd1234'));
    expect(JSON.parse(calls[0][1])).toEqual(session);
  });

  it('ends with true so the webview does not warn', () => {
    expect(buildSessionInjection(session, 'abcd1234').trim().endsWith('true;')).toBe(true);
  });

  it('cannot be broken out of by hostile token text', () => {
    const hostile = { ...session, access_token: '"});globalThis.__pwned=1;("\u2028\u2029</script>' };
    const script = buildSessionInjection(hostile, 'abcd1234');
    const { calls } = run(script);
    expect((globalThis as Record<string, unknown>).__pwned).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(script).not.toMatch(/[\u2028\u2029]/);
    expect(script).not.toContain('</script>');
  });

  it('rejects an invalid project ref', () => {
    expect(() => buildSessionInjection(session, 'a"b')).toThrow();
  });
});
