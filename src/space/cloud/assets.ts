// ─────────────────────────────────────────────────────────────
//  Publication des assets — compression WebP alpha-safe
//  (aucun fond blanc, jamais d'aplatissement de transparence)
// ─────────────────────────────────────────────────────────────

import { SpaceProject } from '../types';
import { getStoredAsset } from '../state/assetsStore';
import { fsCreateDoc } from './firestoreRest';
import { referencedAssetIds } from './snapshot';

/** Marge sous la limite Firestore 1 MiB (et sous les 900 000 caractères de la règle). */
export const CLOUD_ASSET_MAX_LEN = 620_000;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = src;
  });
}

/**
 * Compresse une image sans jamais aplatir l'alpha :
 * canvas transparent (pas de fillRect), WebP qualité décroissante puis downscale.
 */
export async function compressAlphaSafe(
  dataUrl: string,
  maxDim: number = 1024,
  maxLen: number = CLOUD_ASSET_MAX_LEN
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
  let img: HTMLImageElement;
  try {
    img = await loadImageElement(dataUrl);
  } catch {
    return dataUrl;
  }
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const qualities = [0.82, 0.68, 0.55, 0.42];
  let dim = maxDim;
  let last = dataUrl;

  for (let pass = 0; pass < 7; pass += 1) {
    const scale = Math.min(1, dim / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return last;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    for (const q of qualities) {
      const webp = canvas.toDataURL('image/webp', q);
      const candidate = webp.startsWith('data:image/webp')
        ? webp
        : canvas.toDataURL('image/png');
      last = candidate;
      if (candidate.length <= maxLen) return candidate;
    }
    if (dim <= 192) break;
    dim = Math.max(192, Math.round(dim * 0.72));
  }
  return last;
}

/** Envoie un asset (idempotent : 409 = déjà présent, traité comme succès). */
export async function ensureAssetUploaded(assetId: string, dataUrl: string): Promise<void> {
  const compressed = await compressAlphaSafe(dataUrl);
  await fsCreateDoc('spaceAssets', assetId, {
    dataUrl: compressed,
    uploadedAt: new Date().toISOString()
  });
}

export interface PublishAssetsResult {
  total: number;
  uploaded: number;
  failed: string[];
}

/** Envoie tous les assets référencés par le projet (visuels, enseignes, portails, stands). */
export async function publishAssets(
  project: SpaceProject,
  assetData: Record<string, string>,
  onProgress?: (done: number, total: number) => void
): Promise<PublishAssetsResult> {
  const ids = referencedAssetIds(project);
  const failed: string[] = [];
  let done = 0;
  let uploaded = 0;

  for (const id of ids) {
    try {
      let url: string | undefined = assetData[id];
      if (!url) {
        const stored = await getStoredAsset(id);
        url = stored?.dataUrl;
      }
      if (!url) {
        failed.push(id);
      } else {
        await ensureAssetUploaded(id, url);
        uploaded += 1;
      }
    } catch (err) {
      console.warn('[Mockz Espace] Asset non publié :', id, err);
      failed.push(id);
    }
    done += 1;
    onProgress?.(done, ids.length);
  }
  return { total: ids.length, uploaded, failed };
}
