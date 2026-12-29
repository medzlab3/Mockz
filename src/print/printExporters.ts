import { BookSettings, PageSlot } from '../types';
import { composePageCanvas, canvasToJpegBytes, renderSvgToCanvas, pagePreviewDataUrl } from './pageRenderer';
import { pxForMm, mmToPt, printSize } from './printFormat';
import { buildMultiPagePdf, PdfImagePage } from './pdfPages';
import { buildMontagePageSvg, impositionSheets, montageInfo } from './imposition';
import { pageUsesCompose } from './pageRenderer';

export const PRINT_DPI = 150;
export const MARK_MARGIN_MM = 6;

export function slugifyName(name: string): string {
  return (name || 'livret')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'livret';
}

export function exportFileStem(prefix: string, projectName: string): string {
  const d = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${slugifyName(projectName)}-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export interface LivretPdfOptions {
  settings: BookSettings;
  pages: PageSlot[];
  projectName: string;
  clientName?: string;
  bleedMm: 0 | 3 | 5;
  cropMarks: boolean;
  onProgress?: (done: number, total: number) => void;
}

export interface LivretPdfResult {
  bytes: Uint8Array;
  pageCount: number;
  filename: string;
  widthMm: number;
  heightMm: number;
}

/**
 * Page imprimable : blanc autour, œuvre étendue dans le fond perdu (marges
 * coupées), traits de coupe aux angles et mention RVB dans la marge.
 */
export async function renderPrintPageCanvas(
  page: PageSlot,
  settings: BookSettings,
  options: { bleedMm: number; cropMarks: boolean; dpi?: number }
): Promise<HTMLCanvasElement> {
  const dpi = options.dpi ?? PRINT_DPI;
  const size = printSize(settings.format);
  const marks = options.cropMarks ? MARK_MARGIN_MM : 0;
  const bleed = options.bleedMm;
  const margin = marks + bleed;
  const mediaW = size.widthMm + 2 * margin;
  const mediaH = size.heightMm + 2 * margin;
  const W = pxForMm(mediaW, dpi);
  const H = pxForMm(mediaH, dpi);
  const pxPerMm = W / mediaW;
  const finish = settings.insidePaperFinish || settings.paperFinish || 'matte';

  const art = await composePageCanvas(page, settings.format, { widthPx: W, finish });
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // L'œuvre couvre la zone fond perdu comprise (recadrage des bords).
  const bx = margin * pxPerMm - bleed * pxPerMm;
  const by = margin * pxPerMm - bleed * pxPerMm;
  const bw = (size.widthMm + 2 * bleed) * pxPerMm;
  const bh = (size.heightMm + 2 * bleed) * pxPerMm;
  const coverScale = Math.max(bw / art.width, bh / art.height);
  const sw = bw / coverScale;
  const sh = bh / coverScale;
  ctx.drawImage(art, (art.width - sw) / 2, (art.height - sh) / 2, sw, sh, bx, by, bw, bh);

  if (options.cropMarks) {
    const trimX = margin * pxPerMm;
    const trimY = margin * pxPerMm;
    const trimW = size.widthMm * pxPerMm;
    const trimH = size.heightMm * pxPerMm;
    const off = (bleed + 1) * pxPerMm;
    const len = 4 * pxPerMm;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = Math.max(1, 0.25 * pxPerMm);
    ctx.beginPath();
    const corners: Array<[number, number, number, number]> = [
      [trimX, trimY, -1, -1],
      [trimX + trimW, trimY, 1, -1],
      [trimX, trimY + trimH, -1, 1],
      [trimX + trimW, trimY + trimH, 1, 1]
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.moveTo(cx + dx * off, cy);
      ctx.lineTo(cx + dx * (off + len), cy);
      ctx.moveTo(cx, cy + dy * off);
      ctx.lineTo(cx, cy + dy * (off + len));
    }
    ctx.stroke();
    // Mention dans la marge basse : page, profil couleur, fond perdu.
    ctx.fillStyle = '#666666';
    ctx.font = `${Math.max(8, Math.round(2.1 * pxPerMm))}px Helvetica, Arial, sans-serif`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `P. ${page.index} · RVB (non CMJN) · fond perdu ${bleed} mm`,
      pxForMm(4, dpi),
      H - pxForMm(1.6, dpi)
    );
  }
  return canvas;
}

export async function exportLivretPdf(opts: LivretPdfOptions): Promise<LivretPdfResult> {
  const { settings, pages, bleedMm, cropMarks } = opts;
  const size = printSize(settings.format);
  const marks = cropMarks ? MARK_MARGIN_MM : 0;
  const mediaW = size.widthMm + 2 * (marks + bleedMm);
  const mediaH = size.heightMm + 2 * (marks + bleedMm);
  const pdfPages: PdfImagePage[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    const canvas = await renderPrintPageCanvas(pages[i], settings, {
      bleedMm,
      cropMarks,
      dpi: PRINT_DPI
    });
    const jpeg = await canvasToJpegBytes(canvas, 0.9);
    pdfPages.push({
      jpeg,
      width: canvas.width,
      height: canvas.height,
      pageWidthPt: mmToPt(mediaW),
      pageHeightPt: mmToPt(mediaH)
    });
    opts.onProgress?.(i + 1, pages.length);
  }
  const bytes = buildMultiPagePdf(pdfPages, {
    title: `${opts.projectName || 'Livret'} — livret`,
    author: opts.clientName || 'Mockz',
    subject: `Livret ${pages.length} pages · fond perdu ${bleedMm} mm · RVB (non CMJN)`
  });
  return {
    bytes,
    pageCount: pdfPages.length,
    filename: `${exportFileStem('livret', opts.projectName)}.pdf`,
    widthMm: mediaW,
    heightMm: mediaH
  };
}

export interface MontagePdfOptions {
  settings: BookSettings;
  pages: PageSlot[];
  projectName: string;
  clientName?: string;
  onProgress?: (done: number, total: number) => void;
}

export interface MontagePdfResult {
  bytes: Uint8Array;
  sheets: number;
  filename: string;
}

/** Plan de montage : une planche A4 portrait par feuille (recto / verso). */
export async function exportMontagePdf(opts: MontagePdfOptions): Promise<MontagePdfResult> {
  const sheets = impositionSheets(opts.pages.length);
  if (sheets.length === 0) {
    throw new Error('Le livret doit comporter un multiple de 4 pages (4, 8, 12…).');
  }
  const format = opts.settings.format;
  const finish = opts.settings.coverPaperFinish || opts.settings.paperFinish || 'matte';
  const previews: Record<number, string> = {};
  const needed = new Set<number>();
  for (const s of sheets) {
    needed.add(s.front[0]);
    needed.add(s.front[1]);
    needed.add(s.back[0]);
    needed.add(s.back[1]);
  }
  const byIndex = new Map(opts.pages.map((p) => [p.index, p]));
  for (const n of needed) {
    const page = byIndex.get(n);
    if (!page) continue;
    const url = await pagePreviewDataUrl(page, format, finish, 360, 0.8);
    if (url) previews[n] = url;
  }
  const pdfPages: PdfImagePage[] = [];
  for (let i = 0; i < sheets.length; i += 1) {
    const svg = buildMontagePageSvg(sheets[i], {
      format,
      projectName: opts.projectName,
      clientName: opts.clientName,
      previews
    });
    const canvas = await renderSvgToCanvas(svg, 1240);
    const jpeg = await canvasToJpegBytes(canvas, 0.9);
    pdfPages.push({
      jpeg,
      width: canvas.width,
      height: canvas.height,
      pageWidthPt: mmToPt(210),
      pageHeightPt: mmToPt(297)
    });
    opts.onProgress?.(i + 1, sheets.length);
  }
  const info = montageInfo(opts.pages.length);
  const bytes = buildMultiPagePdf(pdfPages, {
    title: `${opts.projectName || 'Livret'} — plan de montage`,
    author: opts.clientName || 'Mockz',
    subject: `Imposition ${info.sheets} feuille(s) · pliage au milieu · ${info.stitches} points d’agrafage`
  });
  return {
    bytes,
    sheets: sheets.length,
    filename: `${exportFileStem('plan-montage', opts.projectName)}.pdf`
  };
}

/** Rendu PNG rapide d'une page (aperçu composite) pour les contrôles. */
export async function pagePrintPreview(
  page: PageSlot,
  settings: BookSettings,
  widthPx = 600
): Promise<string> {
  const canvas = pageUsesCompose(page) || page.imageUrl
    ? await composePageCanvas(page, settings.format, { widthPx, finish: settings.insidePaperFinish })
    : await renderPrintPageCanvas(page, settings, { bleedMm: 0, cropMarks: false });
  return canvas.toDataURL('image/jpeg', 0.85);
}
