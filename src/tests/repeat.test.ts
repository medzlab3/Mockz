import { describe, expect, it } from 'vitest';
import {
  mirrorItems,
  normalizeAngle,
  repeatCircular,
  repeatLinear,
  selectionCenter
} from '../space/repeat';

const item = { x: 0, z: 0, rotation: 0.3 };

describe('répétition, cercle et miroir', () => {
  it('répète en ligne avec un pas par exemplaire', () => {
    const copies = repeatLinear([item], 2, 1.5, -0.5);
    expect(copies.map((c) => [c.x, c.z, c.rotation])).toEqual([
      [1.5, -0.5, 0.3],
      [3, -1, 0.3]
    ]);
    expect(repeatLinear([item], 0, 1, 1)).toEqual([]);
  });

  it('répète en cercle autour d’un centre', () => {
    const copies = repeatCircular([item], 4, 2, 0, { x: 0, z: 0 });
    expect(copies.map((c) => [c.x, c.z])).toEqual([
      [0, 2],
      [2, 0],
      [0, -2],
      [-2, 0]
    ]);
    expect(copies.every((c) => c.rotation === 0.3)).toBe(true);
  });

  it('oriente les copies vers le centre si demandé', () => {
    const copies = repeatCircular([item], 4, 2, 0, { x: 0, z: 0 }, 'center');
    expect(copies[0].rotation).toBeCloseTo(Math.PI, 5);
    expect(copies[1].rotation).toBeCloseTo((3 * Math.PI) / 2, 5);
    const custom = repeatCircular([item], 3, 1, 90, { x: 1, z: 0 }, 'center');
    expect(custom[0].x).toBeCloseTo(2, 2);
    expect(custom[0].z).toBeCloseTo(0, 2);
  });

  it('reflète par rapport à un axe en gardant le sens des objets', () => {
    const xMirror = mirrorItems([{ x: 1, z: 0.5, rotation: 0.3 }], 'x', { x: 0, z: 0 });
    expect(xMirror[0].x).toBeCloseTo(-1, 5);
    expect(xMirror[0].z).toBeCloseTo(0.5, 5);
    expect(xMirror[0].rotation).toBeCloseTo(normalizeAngle(-0.3), 5);

    const zMirror = mirrorItems([{ x: 1, z: 0.5, rotation: 0.3 }], 'z', { x: 0, z: 0 });
    expect(zMirror[0].x).toBeCloseTo(1, 5);
    expect(zMirror[0].z).toBeCloseTo(-0.5, 5);
    expect(zMirror[0].rotation).toBeCloseTo(Math.PI - 0.3, 5);
  });

  it('calcule le centre de la sélection', () => {
    expect(
      selectionCenter([
        { x: 0, z: 0, width: 1, depth: 1 },
        { x: 2, z: 2, width: 1, depth: 1 }
      ])
    ).toEqual({ x: 1, z: 1 });
    expect(selectionCenter([])).toEqual({ x: 0, z: 0 });
  });

  it('normalise les angles', () => {
    expect(normalizeAngle(-0.5)).toBeCloseTo(Math.PI * 2 - 0.5, 6);
    expect(normalizeAngle(Math.PI * 3)).toBeCloseTo(Math.PI, 6);
  });
});
