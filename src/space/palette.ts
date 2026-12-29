// ─────────────────────────────────────────────────────────────
//  Palette de commandes : récents, compteur, surlignage des
//  termes trouvés, exécution sans fermer (Maj + Entrée).
// ─────────────────────────────────────────────────────────────

export interface PaletteCommandLike {
  id: string;
  group: string;
  label: string;
}

export const PALETTE_RECENTS_KEY = 'mockz_palette_recents';
const MAX_RECENTS = 6;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readRecentCommands(storage?: StorageLike | null): string[] {
  try {
    const st = storage ?? defaultStorage();
    const raw = st?.getItem(PALETTE_RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

export function pushRecentCommand(id: string, storage?: StorageLike | null): string[] {
  const next = [id, ...readRecentCommands(storage).filter((x) => x !== id)].slice(0, MAX_RECENTS);
  try {
    const st = storage ?? defaultStorage();
    st?.setItem(PALETTE_RECENTS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

/** Place les commandes récentes en tête (sans filtre), dans l'ordre de récence. */
export function orderCommandsWithRecents<T extends PaletteCommandLike>(
  commands: T[],
  recentIds: string[]
): T[] {
  if (recentIds.length === 0) return commands;
  const rank = new Map(recentIds.map((id, i) => [id, i]));
  const recents = commands
    .filter((c) => rank.has(c.id))
    .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  const rest = commands.filter((c) => !rank.has(c.id));
  return [...recents, ...rest];
}

export function resultCountLabel(count: number): string {
  return `${count} résultat${count > 1 ? 's' : ''}`;
}

function normalizeChar(ch: string): string {
  const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return base || ch.toLowerCase();
}

export interface HighlightPart {
  text: string;
  hit: boolean;
}

/**
 * Découpe un texte en segments surlignés selon les termes recherchés
 * (insensible à la casse et aux accents, correspondance par préfixe de mot).
 */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const tokens = query
    .split(/\s+/)
    .map((t) => t.split('').map(normalizeChar).join(''))
    .filter(Boolean);
  if (tokens.length === 0 || !text) return [{ text, hit: false }];
  const norm = text.split('').map(normalizeChar);
  const hit = new Array(text.length).fill(false);
  for (const token of tokens) {
    let from = 0;
    while (from <= norm.length - token.length) {
      let found = -1;
      for (let i = from; i + token.length <= norm.length; i += 1) {
        let ok = true;
        for (let k = 0; k < token.length; k += 1) {
          if (norm[i + k] !== token[k]) {
            ok = false;
            break;
          }
        }
        if (ok) {
          found = i;
          break;
        }
      }
      if (found === -1) break;
      for (let k = 0; k < token.length; k += 1) hit[found + k] = true;
      from = found + token.length;
    }
  }
  const parts: HighlightPart[] = [];
  let buf = '';
  let cur = hit[0];
  for (let i = 0; i < text.length; i += 1) {
    if (hit[i] !== cur) {
      parts.push({ text: buf, hit: cur });
      buf = '';
      cur = hit[i];
    }
    buf += text[i];
  }
  if (buf) parts.push({ text: buf, hit: cur });
  return parts;
}
