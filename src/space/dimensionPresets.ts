// Dimensions prédéfinies par élément + alerte hors norme.
import type { FurnitureKind } from './types';
import type { FurnitureSpec } from './furniture';

export interface SizePreset {
  label: string;
  width: number;
  depth: number;
  height: number;
}

export const SIZE_PRESETS: Partial<Record<FurnitureKind, SizePreset[]>> = {
  table: [
    { label: '4 pers. · 120 × 80', width: 1.2, depth: 0.8, height: 0.75 },
    { label: '6 pers. · 160 × 90', width: 1.6, depth: 0.9, height: 0.75 },
    { label: '8 pers. · 200 × 100', width: 2.0, depth: 1.0, height: 0.75 }
  ],
  highTable: [
    { label: 'Hauteur 60 cm', width: 1.2, depth: 0.7, height: 0.6 },
    { label: 'Hauteur 80 cm', width: 1.2, depth: 0.7, height: 0.8 },
    { label: 'Hauteur 110 cm', width: 1.2, depth: 0.7, height: 1.1 }
  ],
  gazebo: [
    { label: '3 × 3 m', width: 3, depth: 3, height: 2.8 },
    { label: '4 × 4 m', width: 4, depth: 4, height: 3 },
    { label: '5 × 5 m', width: 5, depth: 5, height: 3.2 }
  ],
  marquee: [
    { label: '5 × 5 m', width: 5, depth: 5, height: 3.2 },
    { label: '8 × 8 m', width: 8, depth: 8, height: 3.8 },
    { label: '10 × 10 m', width: 10, depth: 10, height: 4.2 }
  ],
  platform: [
    { label: '2 × 1 m', width: 2, depth: 1, height: 0.3 },
    { label: '3 × 2 m', width: 3, depth: 2, height: 0.4 },
    { label: '4 × 3 m', width: 4, depth: 3, height: 0.5 }
  ],
  barCounter: [
    { label: '1,80 × 0,60 m', width: 1.8, depth: 0.6, height: 1.1 },
    { label: '2,40 × 0,60 m', width: 2.4, depth: 0.6, height: 1.1 },
    { label: '3,00 × 0,70 m', width: 3, depth: 0.7, height: 1.1 }
  ],
  counter: [
    { label: '1,80 × 0,60 m', width: 1.8, depth: 0.6, height: 1.1 },
    { label: '2,40 × 0,60 m', width: 2.4, depth: 0.6, height: 1.1 }
  ]
};

export function getSizePresets(kind: FurnitureKind): SizePreset[] {
  return SIZE_PRESETS[kind] ?? [];
}

/** Bornes recommandées (≤ 25 % d'écart autour des tailles prédéfinies ou par défaut). */
export function recommendedSizeRange(
  kind: FurnitureKind,
  spec: FurnitureSpec
): { width: [number, number]; depth: [number, number]; height: [number, number] } {
  const presets = SIZE_PRESETS[kind];
  const dims = presets && presets.length > 0 ? presets : [spec.defaults];
  const span = (key: 'width' | 'depth' | 'height') => {
    const values = dims.map((p) => p[key]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    return [Math.min(spec.defaults[key], min) * 0.75, Math.max(spec.defaults[key], max) * 1.25] as [number, number];
  };
  return { width: span('width'), depth: span('depth'), height: span('height') };
}

/** Alerte lisible si une dimension sort des normes recommandées pour ce type d'élément. */
export function sizeOutOfRangeWarning(
  kind: FurnitureKind,
  spec: FurnitureSpec,
  dims: { width: number; depth: number; height: number }
): string | null {
  const range = recommendedSizeRange(kind, spec);
  const issues: string[] = [];
  const fmt = (v: number) => `${v.toFixed(2).replace('.', ',')} m`;
  for (const key of ['width', 'depth', 'height'] as const) {
    const [min, max] = range[key];
    if (dims[key] < min - 0.001) issues.push(`${key === 'width' ? 'largeur' : key === 'depth' ? 'profondeur' : 'hauteur'} ${fmt(dims[key])} sous la norme (${fmt(min)})`);
    else if (dims[key] > max + 0.001) issues.push(`${key === 'width' ? 'largeur' : key === 'depth' ? 'profondeur' : 'hauteur'} ${fmt(dims[key])} au-delà de la norme (${fmt(max)})`);
  }
  return issues.length > 0 ? `Hors norme : ${issues.join(' ; ')}.` : null;
}
