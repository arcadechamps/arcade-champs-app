// Implements: FR-054 (pure parts). Writing and sharing the file lives in saveLog.ts.
import type { SessionLog } from './sessionLog';

const pad = (n: number) => String(n).padStart(2, '0');

export function logFileName(log: { sessionId: string; startedAt: number; config: { gameSlug: string } }): string {
  const d = new Date(log.startedAt);
  const stamp = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  const slug = log.config.gameSlug.replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'game';
  const id = log.sessionId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'unknown';
  return `session-${slug}-${stamp}-${id}.json`;
}

export const serialiseLog = (log: SessionLog): string => JSON.stringify(log, null, 2);
