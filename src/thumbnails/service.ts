import { SpaceProject } from '../space/types';
import { deleteThumbnail, peekThumbnail, readThumbnail, writeThumbnail } from './cache';
import { renderPrintThumbnail, renderSpaceThumbnail } from './render';

export type ThumbKind = 'space' | 'print';

/** Incrémenter quand le rendu change : les anciennes miniatures sont ignorées. */
const THUMB_VERSION = 2;

export function thumbKey(kind: ThumbKind, id: string): string {
  return `v${THUMB_VERSION}:${kind}:${id}`;
}

const inflight = new Map<string, Promise<string | null>>();

/**
 * Renvoie la miniature à jour d'un projet (cache IndexedDB, sinon rendu).
 * `stamp` identifie la version du projet : dès qu'il change, l'image est
 * régénérée au prochain affichage.
 */
export async function ensureThumbnail(
  kind: ThumbKind,
  id: string,
  stamp: string,
  project?: SpaceProject | null
): Promise<string | null> {
  const key = thumbKey(kind, id);
  try {
    const cached = await readThumbnail(key);
    if (cached && cached.stamp === stamp) return cached.url;
  } catch {
    /* cache indisponible : on tente le rendu */
  }

  const flightKey = `${key}@${stamp}`;
  const existing = inflight.get(flightKey);
  if (existing) return existing;

  const job = (async () => {
    try {
      const url =
        kind === 'space'
          ? project
            ? await renderSpaceThumbnail(project)
            : null
          : await renderPrintThumbnail(id);
      if (!url) return null;
      await writeThumbnail(key, stamp, url);
      return url;
    } catch (err) {
      console.warn('[Mockz] miniature indisponible :', err);
      return null;
    } finally {
      inflight.delete(flightKey);
    }
  })();
  inflight.set(flightKey, job);
  return job;
}

export { peekThumbnail, deleteThumbnail };
