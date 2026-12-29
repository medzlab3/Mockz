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

function alignAxis(boxes: AlignBox[], mode: AlignMode, axis: 'x' | 'z'): Record<string, number> {
  if (boxes.length < 2) return {};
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
export function alignBoxesX(boxes: AlignBox[], mode: AlignMode): Record<string, number> {
  return alignAxis(boxes, mode, 'x');
}

/** Aligne les centres sur Z : bord avant, centre, bord arrière de la sélection. */
export function alignBoxesZ(boxes: AlignBox[], mode: AlignMode): Record<string, number> {
  return alignAxis(boxes, mode, 'z');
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
