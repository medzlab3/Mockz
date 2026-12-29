import type { SpaceProject } from './types';
import { buildPlanDxf, buildPlanSheet, dxfToLatin1, sheetToSvg } from './planExport';
import { buildImagePdf } from './pdfWriter';

/** Rendu PDF : A4 paysage à 300 dpi (ratio identique à la planche A3). */
const PDF_PX_W = 3508;
const PDF_PX_H = 2480;
/** Import d'image de fond : côté maximal après réduction (limite le poids localStorage). */
const BG_MAX_PX = 1600;

export function slugifyFileName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'projet';
}

/** Nom de fichier commun : plan-2d-<projet>-<aaaa-mm-jj>.<ext>. */
export function planFileStem(project: SpaceProject, now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `plan-2d-${slugifyFileName(project.name || 'projet')}-${y}-${m}-${d}`;
}

export function downloadBytes(fileName: string, data: BlobPart, mime: string): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Télécharge le plan en SVG vectoriel (planche A3 paysage, cotes et légende). */
export function exportPlanSvg(project: SpaceProject, now = new Date()): string {
  const svg = sheetToSvg(buildPlanSheet(project, { now }));
  const name = `${planFileStem(project, now)}.svg`;
  downloadBytes(name, svg, 'image/svg+xml;charset=utf-8');
  return name;
}

/** Télécharge le plan en DXF R12 (millimètres réels, calques par famille). */
export function exportPlanDxf(project: SpaceProject, now = new Date()): string {
  const dxf = buildPlanDxf(project, { now });
  const name = `${planFileStem(project, now)}.dxf`;
  downloadBytes(name, dxfToLatin1(dxf).buffer as ArrayBuffer, 'application/dxf');
  return name;
}

/** Rastérise un SVG en JPEG (pour l'incorporer au PDF). */
export async function rasterizeSvgToJpeg(
  svg: string,
  pxW: number,
  pxH: number,
  quality = 0.92
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  // Taille en pixels explicite : le navigateur rasterise le vecteur à la résolution demandée.
  const sized = svg
    .replace(/width="[^"]+"/, `width="${pxW}"`)
    .replace(/height="[^"]+"/, `height="${pxH}"`);
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Rendu du plan impossible'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.drawImage(img, 0, 0, pxW, pxH);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return { bytes, width: pxW, height: pxH };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function buildPlanPdfBytes(project: SpaceProject, now = new Date()): Promise<Uint8Array> {
  const sheet = buildPlanSheet(project, { now });
  const { bytes: jpeg, width, height } = await rasterizeSvgToJpeg(
    sheetToSvg(sheet),
    PDF_PX_W,
    PDF_PX_H
  );
  return buildImagePdf({
    jpeg,
    imgWidth: width,
    imgHeight: height,
    title: `${project.name || 'Plan'} — Plan 2D`,
    author: 'Mockz'
  });
}

/** Télécharge le plan en PDF A4 paysage (cartouche, échelle, légende). */
export async function exportPlanPdf(project: SpaceProject, now = new Date()): Promise<string> {
  const bytes = await buildPlanPdfBytes(project, now);
  const name = `${planFileStem(project, now)}.pdf`;
  downloadBytes(name, bytes.buffer as ArrayBuffer, 'application/pdf');
  return name;
}

/** Charge une image de plan, la réduit (côté max 1600 px) et la renvoie en data URL JPEG. */
export async function loadPlanImageFile(
  file: File
): Promise<{ dataUrl: string; width: number; height: number }> {
  const sourceUrl = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error('Lecture du fichier impossible'));
    fr.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image illisible'));
    el.src = sourceUrl;
  });
  const ratio = Math.min(1, BG_MAX_PX / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));
  if (ratio === 1 && file.size < 400_000 && /jpe?g|png|webp/i.test(file.type)) {
    // Petite image : on la garde telle quelle pour préserver la netteté du tracé.
    return { dataUrl: sourceUrl, width: img.naturalWidth, height: img.naturalHeight };
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.82), width: w, height: h };
}
