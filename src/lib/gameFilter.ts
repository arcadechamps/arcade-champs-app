// Implements: FR-073. Pure: title search for the Free Play list.

/** Keeps the games whose title contains the query, ignoring case and surrounding spaces. Order is kept. */
export function filterGames<T extends { title: string }>(games: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (q === '') return games;
  return games.filter((g) => g.title.trim().toLowerCase().includes(q));
}
