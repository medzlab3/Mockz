// ─────────────────────────────────────────────────────────────
//  Bibliothèque : ordre avec les derniers ajouts en tête,
//  favoris réordonnables, suggestions de recherche.
// ─────────────────────────────────────────────────────────────

export const LIBRARY_SUGGESTIONS = ['plante', 'kakémono', 'sol', 'fleurs', 'bar', 'figurant'];

/** Derniers ajouts en tête, le reste dans l'ordre fourni. */
export function orderKindsWithRecents<T extends string>(order: T[], recents: string[]): T[] {
  if (recents.length === 0) return order;
  const recentSet = recents.filter((r): r is T => (order as string[]).includes(r));
  const unique = Array.from(new Set(recentSet));
  return [...unique, ...order.filter((k) => !unique.includes(k))];
}

/** Ordre d'affichage de la famille Favoris : ordre des favoris, puis catalogue. */
export function orderKindsByFavorites<T extends string>(order: T[], favorites: string[]): T[] {
  const inOrder = favorites.filter((f): f is T => (order as string[]).includes(f));
  const set = new Set<string>(inOrder);
  return [...inOrder, ...order.filter((k) => !set.has(k))];
}

/** Déplace un favori d'un cran (delta -1 vers le haut, +1 vers le bas). */
export function moveItem<T>(list: T[], item: T, delta: number): T[] {
  const i = list.indexOf(item);
  if (i === -1) return list;
  const j = Math.max(0, Math.min(list.length - 1, i + delta));
  if (i === j) return list;
  const next = [...list];
  next.splice(i, 1);
  next.splice(j, 0, item);
  return next;
}

/** Retire un élément d'une liste. */
export function removeItem<T>(list: T[], item: T): T[] {
  return list.filter((x) => x !== item);
}
