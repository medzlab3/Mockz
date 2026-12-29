// Préférences de la bibliothèque d'éléments (favoris, récents) et familles de filtres.
// Stockage local, tolérant aux erreurs (mode privé, quota).

const FAV_KEY = 'mockz-space-library-favorites';
const RECENT_KEY = 'mockz-space-library-recents';
const MAX_RECENTS = 6;

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* stockage indisponible : on garde la liste en mémoire de session seulement */
  }
}

export function getFavoriteKinds(): string[] {
  return readList(FAV_KEY);
}

/** Ajoute ou retire un type des favoris et renvoie la nouvelle liste. */
export function toggleFavoriteKind(kind: string): string[] {
  const list = getFavoriteKinds();
  const next = list.includes(kind) ? list.filter((k) => k !== kind) : [...list, kind];
  writeList(FAV_KEY, next);
  return next;
}

/** Remplace la liste des favoris (réordonnancement). */
export function saveFavoriteKinds(kinds: string[]): string[] {
  writeList(FAV_KEY, kinds);
  return kinds;
}

/** Retire un type des récents. */
export function removeRecentKind(kind: string): string[] {
  const next = getRecentKinds().filter((k) => k !== kind);
  writeList(RECENT_KEY, next);
  return next;
}

/** Vide la liste des récents. */
export function clearRecentKinds(): string[] {
  writeList(RECENT_KEY, []);
  return [];
}

export function getRecentKinds(): string[] {
  return readList(RECENT_KEY);
}

/** Place un type en tête des récents (sans doublon, 6 maximum). */
export function pushRecentKind(kind: string): string[] {
  const next = [kind, ...getRecentKinds().filter((k) => k !== kind)].slice(0, MAX_RECENTS);
  writeList(RECENT_KEY, next);
  return next;
}

export interface LibraryFamily {
  id: string;
  label: string;
}

/** Type MIME du glisser-déposer bibliothèque → scène / plan 2D. */
export const LIB_DRAG_MIME = 'application/x-mockz-kind';

export const LIBRARY_FAMILIES: LibraryFamily[] = [
  { id: 'all', label: 'Tout' },
  { id: 'mobilier', label: 'Mobilier' },
  { id: 'scene', label: 'Scène' },
  { id: 'decor', label: 'Déco' },
  { id: 'circulation', label: 'Sol' },
  { id: 'stand', label: 'Stand' },
  { id: 'fav', label: '★ Favoris' }
];
