import { PageFormat, PageSlot, PaperFinish } from '../types';
import {
  computeImageDraw,
  imageFilterCss,
  imageSlots,
  normalizePageImages,
  pageHasCompose
} from './pageImages';
import { templateImageSlots } from './pageTemplates';
import { pageRatio } from './printFormat';

/** Charge une image (data URL, blob, http) dans un élément Image. */
export function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = url;
  });
}

const PAPER_LIGHT = '#fbf8f0';
const PAPER_KRAFT = '#d2b48c';
const PAPER_DARK = '#17130c';

function paperColor(finish?: PaperFinish): string {
  if (finish === 'kraft') return PAPER_KRAFT;
  return PAPER_LIGHT;
}

export interface ComposeOptions {
  /** Largeur du canvas en pixels (défaut 1024). */
  widthPx?: number;
  /** Papier utilisé pour les pages sans modèle (kraft, mat…). */
  finish?: PaperFinish;
}

/**
 * Compose le rendu d'une page : fond du modèle (ou papier), puis les visuels
 * découpés en cadres avec leurs réglages (remplir/ajuster, zoom, cadrage,
 * rotation, luminosité, contraste, saturation).
 */
export async function composePageCanvas(
  page: PageSlot,
  format: PageFormat,
  opts: ComposeOptions = {}
): Promise<HTMLCanvasElement> {
  const W = Math.max(64, Math.round(opts.widthPx ?? 1024));
  const H = Math.max(64, Math.round(W * pageRatio(format)));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Fond : modèle de page (imageUrl) sinon papier.
  if (page.template && page.imageUrl) {
    try {
      const base = await loadHtmlImage(page.imageUrl);
      ctx.drawImage(base, 0, 0, W, H);
    } catch {
      ctx.fillStyle = PAPER_LIGHT;
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    ctx.fillStyle = paperColor(opts.finish);
    ctx.fillRect(0, 0, W, H);
  }

  const images = normalizePageImages(page);
  if (images.length === 0) return canvas;
  const slots = page.template
    ? templateImageSlots(page.template.layoutId, images.length)
    : imageSlots(images.length);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let i = 0; i < images.length && i < slots.length; i += 1) {
    const im = images[i];
    let img: HTMLImageElement;
    try {
      img = await loadHtmlImage(im.url);
    } catch {
      continue;
    }
    const slot = slots[i];
    const sx = slot.x * W;
    const sy = slot.y * H;
    const sw = slot.w * W;
    const sh = slot.h * H;
    const draw = computeImageDraw(sw, sh, img.naturalWidth || img.width, img.naturalHeight || img.height, im);
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, sh);
    ctx.clip();
    ctx.translate(sx + sw / 2, sy + sh / 2);
    if (im.rotation) ctx.rotate((im.rotation * Math.PI) / 180);
    const filter = imageFilterCss(im);
    if (filter !== 'none') ctx.filter = filter;
    ctx.drawImage(img, draw.x - sw / 2, draw.y - sh / 2, draw.w, draw.h);
    ctx.restore();
  }
  return canvas;
}

/** Vrai si la page a besoin du rendu composé (modèle ou visuels multiples). */
export function pageUsesCompose(page: PageSlot): boolean {
  return pageHasCompose(page) || !!page.template;
}

/** Aperçu JPEG léger d'une page composée. */
export async function pagePreviewDataUrl(
  page: PageSlot,
  format: PageFormat,
  finish?: PaperFinish,
  widthPx = 360,
  quality = 0.82
): Promise<string | null> {
  if (!pageUsesCompose(page) && !page.imageUrl) return null;
  try {
    const canvas = await composePageCanvas(page, format, { widthPx, finish });
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return null;
  }
}

/** Octets JPEG d'un canvas. */
export function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.92): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Encodage JPEG impossible'));
          return;
        }
        blob
          .arrayBuffer()
          .then((buf) => resolve(new Uint8Array(buf)))
          .catch(reject);
      },
      'image/jpeg',
      quality
    );
  });
}

/** Rastérise un SVG en canvas (largeur imposée, hauteur d'après le viewBox). */
export async function renderSvgToCanvas(svg: string, widthPx: number): Promise<HTMLCanvasElement> {
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const vbW = vb ? Number(vb[1]) : 1000;
  const vbH = vb ? Number(vb[2]) : 1414;
  const W = Math.max(32, Math.round(widthPx));
  const H = Math.max(32, Math.round((W * vbH) / Math.max(1, vbW)));
  const img = await loadHtmlImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, H);
  return canvas;
}

export { PAPER_DARK, PAPER_KRAFT, PAPER_LIGHT };
