// Cache hors ligne du lien client (dernière version ouverte sans réseau).
import type { SpaceShare } from './types';

const PREFIX = 'mockz_share_offline_';

export function saveShareCache(share: SpaceShare): void {
  try {
    localStorage.setItem(`${PREFIX}${share.shareId}`, JSON.stringify(share));
  } catch {
    /* quota dépassé : le cache hors ligne est facultatif */
  }
}

export function readShareCache(shareId: string): SpaceShare | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${shareId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SpaceShare;
    return parsed && parsed.shareId === shareId && parsed.snapshot ? parsed : null;
  } catch {
    return null;
  }
}

export function clearShareCache(shareId: string): void {
  try {
    localStorage.removeItem(`${PREFIX}${shareId}`);
  } catch {
    /* ignore */
  }
}
