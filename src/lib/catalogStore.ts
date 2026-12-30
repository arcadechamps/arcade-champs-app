// Implements: FR-079 (game data fetched once, shared, kept on device), FR-080 (thumbnails), FR-081 (top scores).
// One module-level store. Screens read it with useCatalog(); nothing else talks to the games table for menus.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useEffect, useSyncExternalStore } from 'react';
import { isFresh, platformFor, thumbnailUrl, topScoresByGame, type TopScore } from './catalog';
import { getEnv } from './env';
import { fetchLeaderboardRows, fetchTestGames, type Game } from './games';
import { ownGameFor } from './ownGames';
import { unplayableReason } from './playable';

export const CATALOG_KEY = 'catalog.v1';
const MAX_AGE_MS = 10 * 60 * 1000;
/** One image size for every card, so the dashboard and Free Play share the same cached file. */
export const THUMB_SIZE = { width: 640, height: 360 } as const;
const PREFETCH_COUNT = 6;

export interface CatalogGame extends Game {
  platform: string;
  thumbnail: string | null;
  top: TopScore | null;
  playable: boolean;
  unplayable: string | null;
}

export interface CatalogState {
  games: CatalogGame[] | null;
  fetchedAt: number | null;
  loading: boolean;
  error: string | null;
}

const initial: CatalogState = { games: null, fetchedAt: null, loading: false, error: null };
let state: CatalogState = initial;
let inFlight: Promise<void> | null = null;
let hydrated = false;
const listeners = new Set<() => void>();

function set(patch: Partial<CatalogState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function build(games: Game[], top: Record<string, TopScore>): CatalogGame[] {
  const { supabaseUrl } = getEnv();
  return games.map((g) => {
    const reason = unplayableReason(g);
    return {
      ...g,
      title: g.title.trim(),
      // FR-112: our own web games run in the browser and in the app.
      platform: ownGameFor(g) ? 'Web & Mobile' : platformFor(g.core),
      thumbnail: thumbnailUrl(supabaseUrl, g.thumbnail_path, THUMB_SIZE),
      top: top[g.id] ?? null,
      playable: !reason,
      unplayable: reason,
    };
  });
}

async function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(CATALOG_KEY);
    if (!raw || state.games) return;
    const saved = JSON.parse(raw) as { games: CatalogGame[]; fetchedAt: number };
    if (!Array.isArray(saved.games)) return;
    // FR-112: an older version may have saved this list, so work out platform and playability again.
    const top = Object.fromEntries(saved.games.flatMap((g) => (g.top ? [[g.id, g.top]] : [])));
    set({ games: build(saved.games, top), fetchedAt: saved.fetchedAt ?? null });
  } catch {
    // A missing or corrupt copy only means a slower first paint.
  }
}

async function fetchFresh() {
  const [gamesResult, scoresResult] = await Promise.allSettled([fetchTestGames(), fetchLeaderboardRows()]);
  if (gamesResult.status === 'rejected') {
    const e = gamesResult.reason;
    set({ loading: false, error: e instanceof Error ? e.message : String(e) });
    return;
  }
  // FR-081: scores are a bonus. A failed read leaves every game without a score.
  const top = scoresResult.status === 'fulfilled' ? topScoresByGame(scoresResult.value) : {};
  const games = build(gamesResult.value, top);
  const fetchedAt = Date.now();
  set({ games, fetchedAt, loading: false, error: null });
  AsyncStorage.setItem(CATALOG_KEY, JSON.stringify({ games, fetchedAt })).catch(() => undefined);
  const urls = games.map((g) => g.thumbnail).filter((u): u is string => !!u).slice(0, PREFETCH_COUNT);
  if (urls.length) Image.prefetch(urls, 'memory-disk').catch(() => undefined);
}

/** Loads the catalogue once. Concurrent callers share the same request; fresh data is not fetched again. */
export function loadCatalog(opts: { force?: boolean } = {}): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    await hydrate();
    if (!opts.force && state.games && isFresh(state.fetchedAt, Date.now(), MAX_AGE_MS)) return;
    set({ loading: true });
    await fetchFresh();
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export const getCatalog = (): CatalogState => state;

export const getCachedGame = (slug: string): CatalogGame | undefined => state.games?.find((g) => g.slug === slug);

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Reads the shared catalogue and starts a load if needed. Returns a refresh function for pull to refresh. */
export function useCatalog() {
  const snapshot = useSyncExternalStore(subscribe, getCatalog, getCatalog);
  useEffect(() => {
    void loadCatalog();
  }, []);
  return { ...snapshot, refresh: () => loadCatalog({ force: true }) };
}

export function resetCatalogForTests() {
  state = initial;
  inFlight = null;
  hydrated = false;
  listeners.clear();
}
