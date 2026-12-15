// Implements: FR-033. Mirrors the website's useScoreExtraction normalisation so results are comparable.
export interface ScoreResult {
  score: number;
  message?: string;
  [key: string]: unknown;
}

const validNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function normalizeScoreResponse(text: string): ScoreResult {
  if (!text) return { score: 0 };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { score: 0, message: text };
  }
  if (typeof raw === 'number') return { score: validNumber(raw) ? raw : 0 };
  if (typeof raw === 'string') {
    const n = Number(raw);
    return { score: raw.trim() !== '' && validNumber(n) ? n : 0 };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const s = obj.score;
    if (validNumber(s)) return { ...obj, score: s };
    if (typeof s === 'string' && s.trim() !== '' && validNumber(Number(s))) return { ...obj, score: Number(s) };
    return { ...obj, score: 0 };
  }
  return { score: 0 };
}
