import { describe, expect, it } from 'vitest';
import { DEFAULT_DOOR, DEFAULT_VENUE, SpaceShape, VenueSpec, WallId } from '../space/types';
import { isInsideRoom, resolveVenue } from '../space/geometry/room';
import { fitDistance, getViewLabel, getViewPreset, ViewKind } from '../space/geometry/views';

function venue(shape: SpaceShape, area: number, wall: WallId = 's'): VenueSpec {
  return {
    ...DEFAULT_VENUE,
    shape,
    area,
    aspect: 1.6,
    doors: [{ ...DEFAULT_DOOR, wall: shape === 'circle' ? 'circle' : wall }]
  };
}

const KINDS: ViewKind[] = ['top', 'face', 'entrance', 'back', 'perspective'];
const SHAPES: SpaceShape[] = ['rect', 'square', 'circle'];

describe('fitDistance', () => {
  it('croît avec la taille de la pièce et reste finie', () => {
    const small = fitDistance(resolveVenue(venue('square', 16)), 1.6);
    const large = fitDistance(resolveVenue(venue('square', 100)), 1.6);
    expect(Number.isFinite(small)).toBe(true);
    expect(Number.isFinite(large)).toBe(true);
    expect(large).toBeGreaterThan(small);
  });

  it('augmente quand l’écran est étroit (portrait)', () => {
    const rv = resolveVenue(venue('rect', 20));
    expect(fitDistance(rv, 0.5)).toBeGreaterThan(fitDistance(rv, 1.8));
  });
});

describe('getViewPreset', () => {
  it('abaisse la caméra quand les murs sont très bas (0,5 m)', () => {
    const low = resolveVenue({ ...venue('square', 16), wallHeight: 0.5 });
    const entrance = getViewPreset(low, 'entrance', 1.6);
    expect(entrance.position[1]).toBeLessThanOrEqual(0.5);
    expect(entrance.position[1]).toBeGreaterThan(0);
    const face = getViewPreset(low, 'face', 1.6);
    expect(face.position[1]).toBeLessThanOrEqual(0.5);
  });

  it('renvoie des coordonnées finies pour toutes les formes et vues', () => {
    for (const shape of SHAPES) {
      const rv = resolveVenue(venue(shape, 20, 's'));
      for (const kind of KINDS) {
        const view = getViewPreset(rv, kind, 1.6);
        for (const n of [...view.position, ...view.target]) {
          expect(Number.isFinite(n)).toBe(true);
        }
      }
    }
  });

  it('vue Haut : caméra au-dessus des murs', () => {
    const rv = resolveVenue(venue('rect', 20));
    const view = getViewPreset(rv, 'top', 1.6);
    expect(view.position[1]).toBeGreaterThan(rv.wallHeight);
    expect(view.target).toEqual([0, 0, 0]);
  });

  it('vue Face : élévation extérieure devant le mur d’entrée', () => {
    const rv = resolveVenue(venue('square', 16, 's'));
    const view = getViewPreset(rv, 'face', 1.6);
    expect(view.position[2]).toBeGreaterThan(rv.depth / 2);
    expect(isInsideRoom(rv, view.position[0], view.position[2])).toBe(false);
    expect(view.target[1]).toBeGreaterThan(0);
  });

  it('vue Entrée : caméra à l’intérieur, juste derrière la porte', () => {
    const rvS = resolveVenue(venue('square', 16, 's'));
    const vS = getViewPreset(rvS, 'entrance', 1.6);
    expect(vS.position[1]).toBeCloseTo(1.62, 6);
    expect(vS.position[2]).toBeLessThan(rvS.depth / 2);
    expect(isInsideRoom(rvS, vS.position[0], vS.position[2])).toBe(true);

    const rvN = resolveVenue(venue('square', 16, 'n'));
    const vN = getViewPreset(rvN, 'entrance', 1.6);
    expect(vN.position[2]).toBeGreaterThan(-rvN.depth / 2);
    expect(isInsideRoom(rvN, vN.position[0], vN.position[2])).toBe(true);

    const rvC = resolveVenue(venue('circle', Math.PI * 9));
    const vC = getViewPreset(rvC, 'entrance', 1.6);
    expect(Math.hypot(vC.position[0], vC.position[2])).toBeLessThan(rvC.radius);
  });

  it('vue Dos : élévation extérieure côté opposé à la porte', () => {
    const rv = resolveVenue(venue('square', 16, 's'));
    const view = getViewPreset(rv, 'back', 1.6);
    expect(view.position[1]).toBeGreaterThan(1.5);
    expect(view.position[2]).toBeLessThan(-rv.depth / 2);
    expect(isInsideRoom(rv, view.position[0], view.position[2])).toBe(false);

    const rvC = resolveVenue(venue('circle', Math.PI * 9));
    const vC = getViewPreset(rvC, 'back', 1.6);
    expect(Math.hypot(vC.position[0], vC.position[2])).toBeGreaterThan(rvC.radius);
  });

  it('vue Perspective : cadrage à la distance de fit', () => {
    const rv = resolveVenue(venue('rect', 20));
    const view = getViewPreset(rv, 'perspective', 1.6);
    const dist = Math.hypot(
      view.position[0] - view.target[0],
      view.position[1] - view.target[1],
      view.position[2] - view.target[2]
    );
    expect(dist).toBeCloseTo(fitDistance(rv, 1.6) * 1.02, 4);
    expect(view.position[1]).toBeGreaterThan(view.target[1]);
    expect(view.position[1]).toBeGreaterThan(rv.wallHeight);
  });
});

describe('libellés', () => {
  it('nomme les vues', () => {
    expect(getViewLabel('top')).toBe('Haut');
    expect(getViewLabel('face')).toBe('Face');
    expect(getViewLabel('entrance')).toBe('Entrée');
    expect(getViewLabel('back')).toBe('Dos');
    expect(getViewLabel('perspective')).toBe('Perspective');
    expect(getViewLabel('free')).toBe('Vue libre');
  });
});
