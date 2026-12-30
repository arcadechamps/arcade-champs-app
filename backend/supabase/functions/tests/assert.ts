// Small assert helpers on node:assert (jsr.io is not reachable from every build machine).
import nodeAssert from 'node:assert/strict';

export function assert(cond: unknown, msg?: string): asserts cond {
  if (!cond) throw new Error(msg ?? 'assertion failed');
}
export function assertEquals<T>(actual: T, expected: T, msg?: string): void {
  try {
    nodeAssert.deepStrictEqual(actual, expected);
  } catch {
    throw new Error(`${msg ? msg + ': ' : ''}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}
export async function assertRejects(fn: () => Promise<unknown>, cls?: new (...a: never[]) => Error): Promise<void> {
  await nodeAssert.rejects(fn, cls as never);
}
