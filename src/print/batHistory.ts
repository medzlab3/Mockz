import { BATApproval, PageSlot } from '../types';

export const BAT_HISTORY_LIMIT = 30;

export function batHistoryKey(projectId: string): string {
  return `mockz_bat_history_${projectId}`;
}

/**
 * Empreinte stable d'une maquette : pages, titres, visuels, réglages et
 * modèles. Permet de savoir si un BAT correspond encore aux pages actuelles.
 */
export function hashPages(pages: PageSlot[]): string {
  let h = 0x811c9dc5;
  const feed = (s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 0x1f;
    h = Math.imul(h, 0x01000193);
  };
  for (const p of pages) {
    feed(String(p.index));
    feed(p.title || '');
    if (p.imageUrl) {
      feed(`${p.imageUrl.length}:${p.imageUrl.slice(0, 48)}:${p.imageUrl.slice(-24)}`);
    } else {
      feed('-');
    }
    if (Array.isArray(p.images)) {
      for (const im of p.images) {
        feed(
          `img:${im.url.length}:${im.url.slice(-24)}:${im.fit}:${im.zoom}:${im.offsetX}:${im.offsetY}:${im.rotation}:${im.brightness}:${im.contrast}:${im.saturation}`
        );
      }
    }
    if (p.template) {
      feed(`tpl:${p.template.layoutId}:${p.template.values.title}:${p.template.values.body}`);
    }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function normalizeBatHistory(raw: unknown): BATApproval[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is BATApproval =>
        !!entry && typeof entry === 'object' && typeof (entry as BATApproval).approved === 'boolean'
    )
    .slice(0, BAT_HISTORY_LIMIT);
}

/**
 * Ajoute une validation BAT à l'historique : numérote la version (révision)
 * et fige l'empreinte de la maquette validée. La plus récente est en tête.
 */
export function recordBatApproval(
  history: BATApproval[],
  approval: BATApproval,
  pages: PageSlot[]
): { entry: BATApproval; history: BATApproval[] } {
  const revision = history.reduce((max, h) => Math.max(max, h.revision ?? 0), 0) + 1;
  const entry: BATApproval = { ...approval, revision, pagesHash: hashPages(pages) };
  return {
    entry,
    history: [entry, ...history].slice(0, BAT_HISTORY_LIMIT)
  };
}

/** Vrai si la maquette actuelle diffère de celle validée par le BAT. */
export function isBatOutdated(approval: BATApproval | null | undefined, pages: PageSlot[]): boolean {
  if (!approval || !approval.approved) return false;
  if (!approval.pagesHash) return false;
  return approval.pagesHash !== hashPages(pages);
}

export function loadBatHistory(projectId: string): BATApproval[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    return normalizeBatHistory(JSON.parse(localStorage.getItem(batHistoryKey(projectId)) || '[]'));
  } catch {
    return [];
  }
}

export function saveBatHistory(projectId: string, history: BATApproval[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (history.length === 0) localStorage.removeItem(batHistoryKey(projectId));
    else localStorage.setItem(batHistoryKey(projectId), JSON.stringify(history.slice(0, BAT_HISTORY_LIMIT)));
  } catch {
    /* stockage indisponible */
  }
}

export function batEntryLabel(entry: BATApproval): string {
  const rev = entry.revision ? `Version ${entry.revision}` : 'Version';
  const date = entry.approvedAt ? new Date(entry.approvedAt).toLocaleString('fr-FR') : '';
  return `${rev} · ${date}`;
}
