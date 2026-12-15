// Implements: FR-054 (recovered logs). Pure parts; storage is in recoveryStore.ts.
import { z } from 'zod';
import { createLogBuilder, SessionLogSchema, type SessionLog } from '@/metrics/sessionLog';

const MarkerSchema = z.object({
  sessionId: z.string(),
  startedAt: z.number(),
  device: SessionLogSchema.shape.device,
  config: SessionLogSchema.shape.config,
});

export type ActiveMarker = z.infer<typeof MarkerSchema>;

export function parseMarker(raw: string | null): ActiveMarker | null {
  if (!raw) return null;
  try {
    const r = MarkerSchema.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export function buildRecoveredLog(marker: ActiveMarker, now: number): SessionLog {
  const b = createLogBuilder(marker);
  b.addError({ t: now - marker.startedAt, code: 'recovered', message: 'The app was closed or killed before this session ended.' });
  return b.finish('recovered', now);
}
