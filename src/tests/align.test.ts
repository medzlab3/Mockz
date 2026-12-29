import { describe, expect, it } from 'vitest';
import { alignBoxesX, alignBoxesZ, distributeBoxes, type AlignBox } from '../space/align';

const boxes: AlignBox[] = [
  { id: 'a', x: -2, z: 1, width: 1, depth: 0.5 },
  { id: 'b', x: 0, z: -1, width: 2, depth: 1 },
  { id: 'c', x: 3, z: 2, width: 1, depth: 0.6 }
];

describe('alignement et répartition de la sélection', () => {
  it('aligne sur le bord gauche, le centre ou le bord droit (X)', () => {
    expect(alignBoxesX(boxes, 'start')).toEqual({ a: -2, b: -1.5, c: -2 });
    expect(alignBoxesX(boxes, 'center')).toEqual({ a: 0.5, b: 0.5, c: 0.5 });
    expect(alignBoxesX(boxes, 'end')).toEqual({ a: 3, b: 2.5, c: 3 });
  });

  it('aligne sur le bord avant, le milieu ou le bord arrière (Z)', () => {
    expect(alignBoxesZ(boxes, 'start')).toEqual({ a: -1.25, b: -1, c: -1.2 });
    expect(alignBoxesZ(boxes, 'center')).toEqual({ a: 0.4, b: 0.4, c: 0.4 });
    expect(alignBoxesZ(boxes, 'end')).toEqual({ a: 2.05, b: 1.8, c: 2 });
  });

  it('répartit à intervalles égaux sans déplacer les extrêmes', () => {
    expect(distributeBoxes(boxes, 'x')).toEqual({ a: -2, b: 0.5, c: 3 });
    expect(distributeBoxes(boxes, 'z')).toEqual({ b: -1, a: 0.5, c: 2 });
  });

  it('ne touche à rien avec moins de deux ou trois éléments', () => {
    expect(alignBoxesX([boxes[0]], 'start')).toEqual({});
    expect(alignBoxesZ([], 'center')).toEqual({});
    expect(distributeBoxes(boxes.slice(0, 2), 'x')).toEqual({});
  });

  it('arrondit au centimètre', () => {
    const odd: AlignBox[] = [
      { id: 'p', x: 0.1, z: 0, width: 0.7, depth: 0.3 },
      { id: 'q', x: 1.05, z: 0, width: 0.9, depth: 0.3 }
    ];
    const out = alignBoxesX(odd, 'center');
    expect(out.p).toBeCloseTo(0.63, 2);
    expect(out.q).toBeCloseTo(0.63, 2);
    expect(Object.values(out).every((v) => Number(v.toFixed(2)) === v)).toBe(true);
  });
});
