import { describe, expect, it } from 'vitest';
import {
  polygonFromSideLengths,
  polygonSideLengths,
  regularPolygonAreaFromSide,
  regularPolygonSideFromArea
} from '../space/geometry/polygonSides';

describe('dimensions des côtés de polygone', () => {
  it('convertit côté et surface d’un polygone régulier', () => {
    for (const sides of [3, 4, 5, 6, 8]) {
      const area = regularPolygonAreaFromSide(sides, 2.4);
      expect(regularPolygonSideFromArea(sides, area)).toBeCloseTo(2.4, 6);
    }
    expect(regularPolygonAreaFromSide(4, 2)).toBeCloseTo(4, 6);
  });

  it('reconstruit un quadrilatère à partir de ses quatre côtés', () => {
    const pts = polygonFromSideLengths([4, 3, 4, 3], [
      { x: 2, z: -1.5 },
      { x: 2, z: 1.5 },
      { x: -2, z: 1.5 },
      { x: -2, z: -1.5 }
    ]);
    expect(pts).not.toBeNull();
    const sides = polygonSideLengths(pts!);
    expect(sides[0]).toBeCloseTo(4, 1);
    expect(sides[1]).toBeCloseTo(3, 1);
    expect(sides[2]).toBeCloseTo(4, 1);
    expect(sides[3]).toBeCloseTo(3, 1);
  });

  it('reconstruit un triangle obtus et un triangle 3-4-5', () => {
    for (const lengths of [
      [3, 4, 5],
      [1, 1, 1.9],
      [2, 2.5, 2.5]
    ]) {
      const pts = polygonFromSideLengths(lengths);
      expect(pts).not.toBeNull();
      const sides = polygonSideLengths(pts!);
      lengths.forEach((len, i) => expect(sides[i]).toBeCloseTo(len, 1));
    }
  });

  it('refuse les longueurs impossibles', () => {
    expect(polygonFromSideLengths([1, 1, 5])).toBeNull();
    expect(polygonFromSideLengths([3, 4])).toBeNull();
    expect(polygonFromSideLengths([3, 0, 4])).toBeNull();
    expect(polygonFromSideLengths([3, -2, 4])).toBeNull();
    expect(polygonFromSideLengths([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])).toBeNull();
  });
});
