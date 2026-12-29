import { describe, expect, it } from 'vitest';
import type { ResolvedVenue } from '../space/geometry/room';
import { snapPlacement } from '../space/snap';

const rect = { shape: 'rect', width: 6, depth: 4 } as unknown as ResolvedVenue;
const circle = { shape: 'circle', radius: 4 } as unknown as ResolvedVenue;

describe('aimantation du placement 3D', () => {
  it('accroche à la grille de 25 cm', () => {
    expect(snapPlacement(rect, 0.37, 1.12, 1, 1)).toEqual({ x: 0.25, z: 1 });
    expect(snapPlacement(rect, 1.4, -0.62, 1, 1)).toEqual({ x: 1.5, z: -0.5 });
  });

  it('centre sur les axes de l’espace', () => {
    expect(snapPlacement(rect, 0.07, -0.08, 1, 1)).toEqual({ x: 0, z: 0 });
    expect(snapPlacement(rect, 0.16, 0.5, 1, 1)).toEqual({ x: 0.25, z: 0.5 });
  });

  it('plaque contre les murs quand le bord est à moins de 14 cm', () => {
    // Mur gauche : demi-largeur 3, objet de 1 m → centre plaqué à -2,5.
    expect(snapPlacement(rect, -2.45, 0.5, 1, 1).x).toBe(-2.5);
    // Mur droit.
    expect(snapPlacement(rect, 2.42, 0.5, 1, 1).x).toBe(2.5);
    // Mur avant : demi-profondeur 2, objet de 0,6 m → centre plaqué à -1,7.
    expect(snapPlacement(rect, 0.5, -1.72, 1, 0.6).z).toBe(-1.7);
  });

  it('accroche au bord intérieur d’un cercle', () => {
    const snapped = snapPlacement(circle, 3.42, 0, 1, 1);
    expect(snapped.x).toBeCloseTo(3.5, 2);
    expect(snapped.z).toBeCloseTo(0, 2);
  });

  it('ne modifie rien quand l’aimant est désactivé', () => {
    expect(snapPlacement(rect, 0.37, 1.12, 1, 1, false)).toEqual({ x: 0.37, z: 1.12 });
  });
});
