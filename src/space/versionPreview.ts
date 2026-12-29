import type { SpaceProject } from './types';
import { renderSpaceThumbnail } from '../thumbnails/render';

const PREVIEW_W = 320;
const PREVIEW_QUALITY = 0.7;

/**
 * Aperçu léger d'une version : la miniature 3D réelle du projet est rendue puis
 * réduite en JPEG (environ 15 Ko) pour tenir dans le stockage local.
 * Renvoie null si le rendu WebGL est indisponible.
 */
export async function makeVersionPreview(project: SpaceProject): Promise<string | null> {
  try {
    const url = await renderSpaceThumbnail(project);
    if (!url) return null;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('aperçu illisible'));
      el.src = url;
    });
    const w = PREVIEW_W;
    const h = Math.max(1, Math.round((PREVIEW_W * (img.naturalHeight || 400)) / Math.max(1, img.naturalWidth || 880)));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#14110d';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', PREVIEW_QUALITY);
  } catch {
    return null;
  }
}
