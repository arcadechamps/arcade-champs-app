// Interfaces between the request handlers and the outside world. Real implementations: deps.ts.
// Tests pass fakes (tests/fakes.ts) or a real local Postgres (tests/integration.test.ts).

export type Platform = 'android' | 'ios';
export type Mode = 'practice' | 'test' | 'contest';
export type SessionStatus = 'active' | 'submitted' | 'finalized' | 'abandoned';

export interface SessionRow {
  id: string;
  user_id: string;
  game_id: string;
  game_slug: string;
  contest_id: string | null;
  mode: Mode;
  platform: Platform;
  page_version: string | null;
  duration_seconds: number;
  status: SessionStatus;
  created_at: Date;
  play_started_at: Date | null;
  deadline_at: Date | null;
  submitted_at: Date | null;
  finalized_at: Date | null;
  score: number | null;
  verdict: 'clean' | 'suspected' | 'confirmed' | null;
  eligible: boolean | null;
  review_decision: 'approved' | 'rejected' | null;
  finalize_attempts: number;
}

export interface Db {
  startSession(a: {
    userId: string; gameId: string; mode: Mode; platform: Platform; appVersion: string; pageVersion: string | null;
    nonceHash: string; durationSeconds: number; contestId: string | null;
  }): Promise<SessionRow>;
  checkSession(a: { sessionId: string; userId: string; nonceHash: string }): Promise<string | null>;
  recordHeartbeat(a: { sessionId: string; userId: string; nonceHash: string; seq: number; path: string; bytes: number; summary: Record<string, number> }): Promise<SessionRow>;
  checkUpload(a: { sessionId: string; userId: string; nonceHash: string; kind: 'screenshot' | 'recording'; idx: number }): Promise<string | null>;
  recordUpload(a: { sessionId: string; userId: string; nonceHash: string; kind: 'screenshot' | 'recording'; idx: number; path: string; bytes: number }): Promise<void>;
  submitSession(a: { sessionId: string; userId: string; nonceHash: string }): Promise<SessionRow>;
  sessionForUser(sessionId: string, userId: string): Promise<SessionRow | null>;
  claimDue(limit: number): Promise<SessionRow[]>;
  chunks(sessionId: string): Promise<{ seq: number; path: string }[]>;
  uploads(sessionId: string): Promise<{ kind: string; idx: number; path: string }[]>;
  rulesFor(platform: Platform, gameId: string): Promise<{ code: string; threshold: Record<string, unknown>; mode: 'off' | 'shadow' | 'flag' | 'reject' }[]>;
  pageVersions(): Promise<{ version: string; status: 'current' | 'allowed' | 'retired' }[]>;
  gameTitle(gameId: string): Promise<string | null>;
  finalize(a: {
    sessionId: string; score: number | null; scoreRaw: string | null; verdict: 'clean' | 'suspected'; eligible: boolean;
    reasons: string[]; ruleResults: unknown; telemetrySummary: unknown;
  }): Promise<SessionRow>;
}

export interface Storage {
  put(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(bucket: string, path: string): Promise<Uint8Array | null>;
  remove(bucket: string, path: string): Promise<void>;
  signedUploadUrl(bucket: string, path: string): Promise<{ url: string; token: string }>;
  size(bucket: string, path: string): Promise<number | null>;
}

export interface Reader {
  read(png: Uint8Array, gameName: string): Promise<{ score: number | null; raw: string }>;
}

export interface Deps {
  db: Db;
  storage: Storage;
  reader: Reader | null;
  userFromJwt(jwt: string): Promise<string | null>;
  env: {
    contestsEnabled: boolean;
    testSessionSeconds: number;
    readShot2: boolean;
  };
  now(): number;
  randomBytes(n: number): Uint8Array;
  /** Runs work after the response when the runtime allows it (EdgeRuntime.waitUntil); tests await it. */
  background(p: Promise<unknown>): void;
  log(event: string, data: Record<string, unknown>): void;
}

export const BUCKETS = {
  screenshots: 'mobile-screenshots',
  recordings: 'mobile-recordings',
  telemetry: 'mobile-telemetry',
} as const;
