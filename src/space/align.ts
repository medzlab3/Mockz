// Alignement et répartition d'une sélection d'éléments (mobilier + panneaux libres).
// Fonctions pures : renvoient la nouvelle position (x ou z) de chaque élément.

export interface AlignBox {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export type AlignMode = 'start' | 'center' | 'end';

const round = (v: number) => Math.round(v * 100) / 100;

function alignAxis(
  boxes: AlignBox[],
  mode: AlignMode,
  axis: 'x' | 'z',
  referenceId?: string | null
): Record<string, number> {
  if (boxes.length < 2) return {};
  const reference = referenceId ? boxes.find((b) => b.id === referenceId) : null;
  if (reference) {
    const pos = (b: AlignBox) => (axis === 'x' ? b.x : b.z);
    const size = (b: AlignBox) => (axis === 'x' ? b.width : b.depth);
    const refPos = pos(reference);
    const refSize = size(reference);
    const out: Record<string, number> = {};
    boxes.forEach((b) => {
      if (b.id === reference.id) {
        out[b.id] = round(refPos);
        return;
      }
      if (mode === 'start') out[b.id] = round(refPos - refSize / 2 + size(b) / 2);
      else if (mode === 'end') out[b.id] = round(refPos + refSize / 2 - size(b) / 2);
      else out[b.id] = round(refPos);
    });
    return out;
  }
  const pos = (b: AlignBox) => (axis === 'x' ? b.x : b.z);
  const size = (b: AlignBox) => (axis === 'x' ? b.width : b.depth);
  const out: Record<string, number> = {};
  if (mode === 'start') {
    const start = Math.min(...boxes.map((b) => pos(b) - size(b) / 2));
    boxes.forEach((b) => {
      out[b.id] = round(start + size(b) / 2);
    });
    return out;
  }
  if (mode === 'end') {
    const end = Math.max(...boxes.map((b) => pos(b) + size(b) / 2));
    boxes.forEach((b) => {
      out[b.id] = round(end - size(b) / 2);
    });
    return out;
  }
  const min = Math.min(...boxes.map((b) => pos(b) - size(b) / 2));
  const max = Math.max(...boxes.map((b) => pos(b) + size(b) / 2));
  const center = (min + max) / 2;
  boxes.forEach((b) => {
    out[b.id] = round(center);
  });
  return out;
}

/** Aligne les centres sur X : bord gauche, centre, bord droit de la sélection. */
export function alignBoxesX(
  boxes: AlignBox[],
  mode: AlignMode,
  referenceId?: string | null
): Record<string, number> {
  return alignAxis(boxes, mode, 'x', referenceId);
}

/** Aligne les centres sur Z : bord avant, centre, bord arrière de la sélection. */
export function alignBoxesZ(
  boxes: AlignBox[],
  mode: AlignMode,
  referenceId?: string | null
): Record<string, number> {
  return alignAxis(boxes, mode, 'z', referenceId);
}

/** Répartit les centres régulièrement entre le premier et le dernier (3 éléments minimum). */
export function distributeBoxes(boxes: AlignBox[], axis: 'x' | 'z'): Record<string, number> {
  if (boxes.length < 3) return {};
  const sorted = [...boxes].sort((a, b) => (axis === 'x' ? a.x - b.x : a.z - b.z));
  const first = axis === 'x' ? sorted[0].x : sorted[0].z;
  const last = axis === 'x' ? sorted[sorted.length - 1].x : sorted[sorted.length - 1].z;
  const step = (last - first) / (sorted.length - 1);
  const out: Record<string, number> = {};
  sorted.forEach((b, i) => {
    out[b.id] = round(i === 0 ? first : i === sorted.length - 1 ? last : first + step * i);
  });
  return out;
}

/**
 * Répartit les éléments avec des intervalles d'air égaux entre leurs bords
 * (le premier et le dernier restent en place, 3 éléments minimum).
 */
export function distributeBoxesGaps(boxes: AlignBox[], axis: 'x' | 'z'): Record<string, number> {
  if (boxes.length < 3) return {};
  const pos = (b: AlignBox) => (axis === 'x' ? b.x : b.z);
  const size = (b: AlignBox) => (axis === 'x' ? b.width : b.depth);
  const sorted = [...boxes].sort((a, b) => pos(a) - pos(b));
  const firstStart = pos(sorted[0]) - size(sorted[0]) / 2;
  const lastEnd = pos(sorted[sorted.length - 1]) + size(sorted[sorted.length - 1]) / 2;
  const totalSize = sorted.reduce((acc, b) => acc + size(b), 0);
  const gap = (lastEnd - firstStart - totalSize) / (sorted.length - 1);
  const out: Record<string, number> = {};
  let cursor = firstStart;
  sorted.forEach((b, i) => {
    const center = cursor + size(b) / 2;
    out[b.id] = round(i === 0 || i === sorted.length - 1 ? pos(b) : center);
    cursor += size(b) + gap;
  });
  return out;
}
