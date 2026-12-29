import { PageFormat } from '../types';

export interface PrintSize {
  widthMm: number;
  heightMm: number;
  label: string;
}

/** Dimensions réelles d'une page de livret, en millimètres. */
export const PRINT_SIZES: Record<PageFormat, PrintSize> = {
  a5: { widthMm: 148, heightMm: 210, label: 'A5 Portrait (148 × 210 mm)' },
  a4: { widthMm: 210, heightMm: 297, label: 'A4 Portrait (210 × 297 mm)' },
  square: { widthMm: 150, heightMm: 150, label: 'Carré (150 × 150 mm)' },
  landscape: { widthMm: 210, heightMm: 148, label: 'A5 Paysage (210 × 148 mm)' }
};

export function printSize(format: PageFormat): PrintSize {
  return PRINT_SIZES[format] || PRINT_SIZES.a5;
}

/** Rapport hauteur / largeur d'une page (1,41 pour A5, 1 pour carré). */
export function pageRatio(format: PageFormat): number {
  const s = printSize(format);
  return s.heightMm / s.widthMm;
}

/** Feuille d'impression : deux pages côte à côte (A4 pour A5, A3 pour A4…). */
export function sheetSizeMm(format: PageFormat): { widthMm: number; heightMm: number } {
  const s = printSize(format);
  return { widthMm: s.widthMm * 2, heightMm: s.heightMm };
}

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

export function pxForMm(mm: number, dpi: number): number {
  return Math.round((mm * dpi) / 25.4);
}
