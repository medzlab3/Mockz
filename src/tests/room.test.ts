import { describe, expect, it } from 'vitest';
import { DEFAULT_DOOR, DEFAULT_VENUE, VenueSpec } from '../space/types';
import {
  clampToRoom,
  getCirclePoint,
  getDoorOffsetRange,
  getDoorPlacement,
  getDoorWorld,
  getFreeSpans,
  getWallFrame,
  isInsideRoom,
  resolveVenue,
  sanitizeVenue
} from '../space/geometry/room';

function venue(patch: Partial<VenueSpec> = {}, doorPatch: Partial<VenueSpec['doors'][number]> = {}): VenueSpec {
  return {
    ...DEFAULT_VENUE,
    ...patch,
    doors: [{ ...DEFAULT_DOOR, ...doorPatch }]
  };
}

describe('resolveVenue — dimensions depuis la surface', () => {
  it('rectangle 20 m² ratio 1,6 → 5,66 × 3,54 m', () => {
    const rv = resolveVenue(venue({ shape: 'rect', area: 20, aspect: 1.6 }));
    expect(rv.width).toBeCloseTo(5.6569, 3);
    expect(rv.depth).toBeCloseTo(3.5355, 3);
    expect(rv.width * rv.depth).toBeCloseTo(20, 6);
    expect(rv.perimeter).toBeCloseTo(18.3848, 3);
  });

  it('carré 16 m² → 4 × 4 m', () => {
    const rv = resolveVenue(venue({ shape: 'square', area: 16, aspect: 2.5 }));
    expect(rv.width).toBeCloseTo(4, 6);
    expect(rv.depth).toBeCloseTo(4, 6);
    expect(rv.perimeter).toBeCloseTo(16, 6);
  });

  it('cercle 4π m² → rayon 2 m', () => {
    const rv = resolveVenue(venue({ shape: 'circle', area: Math.PI * 4 }));
    expect(rv.radius).toBeCloseTo(2, 6);
    expect(rv.width).toBeCloseTo(4, 6);
    expect(rv.perimeter).toBeCloseTo(4 * Math.PI, 6);
  });

  it('force le mur circle pour un cercle et ramène les murs rect vers s', () => {
    const circle = resolveVenue(venue({ shape: 'circle' }, { wall: 'n' }));
    expect(circle.door.wall).toBe('circle');
    const rect = resolveVenue(venue({ shape: 'rect' }, { wall: 'circle' }));
    expect(rect.door.wall).toBe('s');
  });
});

describe('repères de murs', () => {
  const rv = resolveVenue(venue({ shape: 'square', area: 16 }));

  it('mur fond (n) : origine coin haut-gauche, tangente +x, normale entrante +z', () => {
    const f = getWallFrame(rv, 'n');
    expect(f.origin).toEqual([-2, -2]);
    expect(f.tangent).toEqual([1, 0]);
    expect(f.inward).toEqual([0, 1]);
    expect(f.length).toBe(4);
    expect(f.rotationY).toBeCloseTo(0, 6);
    expect(f.center).toEqual([0, -2]);
  });

  it('mur façade (s) : origines et normales cohérentes', () => {
    const f = getWallFrame(rv, 's');
    expect(f.origin).toEqual([2, 2]);
    expect(f.tangent).toEqual([-1, 0]);
    expect(f.inward).toEqual([0, -1]);
    expect(f.center[0]).toBeCloseTo(0, 6);
    expect(f.center[1]).toBeCloseTo(2, 6);
    // ±π sont équivalents (atan2 peut renvoyer -π selon le signe du zéro)
    expect(Math.cos(f.rotationY)).toBeCloseTo(-1, 6);
    expect(Math.sin(f.rotationY)).toBeCloseTo(0, 6);
  });

  it('murs ouest et est ont la bonne longueur (profondeur) et la normale vers l’intérieur', () => {
    const w = getWallFrame(rv, 'w');
    const e = getWallFrame(rv, 'e');
    expect(w.length).toBe(4);
    expect(w.inward).toEqual([1, 0]);
    expect(e.inward).toEqual([-1, 0]);
    expect(w.center).toEqual([-2, 0]);
    expect(e.center).toEqual([2, 0]);
  });

  it('cercle : point à s = 0 au nord, s = quart de périmètre à l’est', () => {
    const rvC = resolveVenue(venue({ shape: 'circle', area: Math.PI * 9 }));
    const p0 = getCirclePoint(rvC, 0);
    expect(p0.x).toBeCloseTo(0, 6);
    expect(p0.z).toBeCloseTo(-3, 6);
    const q = getCirclePoint(rvC, rvC.perimeter / 4);
    expect(q.x).toBeCloseTo(3, 6);
    expect(q.z).toBeCloseTo(0, 6);
    expect(q.inward[0]).toBeCloseTo(-1, 6);
  });
});

describe('porte', () => {
  it('centre la porte et la cale à l’intérieur du mur', () => {
    const rv = resolveVenue(venue({ shape: 'square', area: 16 }, { offset: 0, width: 0.9 }));
    const dp0 = getDoorPlacement(rv);
    expect(dp0.start).toBeCloseTo(0.12, 6);
    expect(dp0.center).toBeCloseTo(0.57, 6);

    const dp1 = getDoorPlacement(rv, { ...rv.door, offset: 1 });
    expect(dp1.end).toBeCloseTo(3.88, 6);
  });

  it('plage d’offset valide pour un mur de 4 m et une porte de 0,9 m', () => {
    const rv = resolveVenue(venue({ shape: 'square', area: 16 }));
    const range = getDoorOffsetRange(rv, rv.door);
    expect(range.min).toBeCloseTo((0.45 + 0.12) / 4, 6);
    expect(range.max).toBeCloseTo(1 - range.min, 6);
  });

  it('position monde et direction sortante selon le mur', () => {
    const rvS = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 's', offset: 0.5 }));
    const dS = getDoorWorld(rvS);
    expect(dS.x).toBeCloseTo(0, 6);
    expect(dS.z).toBeCloseTo(2, 6);
    expect(dS.outward).toEqual([-0, 1]);

    const rvN = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 'n', offset: 0.5 }));
    const dN = getDoorWorld(rvN);
    expect(dN.z).toBeCloseTo(-2, 6);
    expect(dN.outward).toEqual([-0, -1]);
  });

  it('cercle : porte offset 0,25 → à l’est, sortante vers +x', () => {
    const rv = resolveVenue(venue({ shape: 'circle', area: Math.PI * 9 }, { offset: 0.25 }));
    const d = getDoorWorld(rv);
    expect(d.x).toBeCloseTo(3, 6);
    expect(d.z).toBeCloseTo(0, 6);
    expect(d.outward[0]).toBeCloseTo(1, 6);
    expect(d.outward[1]).toBeCloseTo(0, 6);
  });
});

describe('segments libres (hors porte)', () => {
  it('sans porte sur le mur : un seul segment', () => {
    const rv = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 'n', offset: 0.5 }));
    const spans = getFreeSpans(rv, 's');
    expect(spans).toHaveLength(1);
    expect(spans[0].start).toBeCloseTo(0.1, 6);
    expect(spans[0].end).toBeCloseTo(3.9, 6);
  });

  it('porte centrée sur le mur : deux segments symétriques', () => {
    const rv = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 's', offset: 0.5, width: 0.9 }));
    const spans = getFreeSpans(rv, 's');
    expect(spans).toHaveLength(2);
    expect(spans[0].end - spans[0].start).toBeCloseTo(1.35, 6);
    expect(spans[1].end - spans[1].start).toBeCloseTo(1.35, 6);
    expect(spans[0].end).toBeCloseTo(1.45, 6);
    expect(spans[1].start).toBeCloseTo(2.55, 6);
  });

  it('cercle : arc libre = périmètre − porte − marges', () => {
    const rv = resolveVenue(venue({ shape: 'circle', area: Math.PI * 9 }, { offset: 0.25, width: 0.9 }));
    const spans = getFreeSpans(rv, 'circle');
    expect(spans).toHaveLength(1);
    const spanLen = spans[0].end - spans[0].start;
    expect(spanLen).toBeCloseTo(rv.perimeter - 0.9 - 0.2, 6);
  });
});

describe('bornes et clamp', () => {
  it('rectangle : point extérieur ramené dans la pièce', () => {
    const rv = resolveVenue(venue({ shape: 'square', area: 16 }));
    expect(clampToRoom(rv, 5, 5)).toEqual([2, 2]);
    expect(clampToRoom(rv, -5, 1, 0.5)).toEqual([-1.5, 1]);
    expect(isInsideRoom(rv, 0, 0)).toBe(true);
    expect(isInsideRoom(rv, 2.1, 0)).toBe(false);
  });

  it('cercle : point ramené sur le rayon', () => {
    const rv = resolveVenue(venue({ shape: 'circle', area: Math.PI * 4 }));
    const [x, z] = clampToRoom(rv, 10, 0);
    expect(x).toBeCloseTo(2, 6);
    expect(z).toBeCloseTo(0, 6);
    expect(isInsideRoom(rv, 1.9, 0)).toBe(true);
    expect(isInsideRoom(rv, 2.1, 0)).toBe(false);
  });
});

describe('sanitizeVenue', () => {
  it('borne la surface, la hauteur et la porte', () => {
    const dirty = sanitizeVenue({
      shape: 'square',
      area: 0,
      aspect: 3,
      wallHeight: 0.2,
      floor: 'concrete',
      walls: 'white',
      hiddenWalls: ['n', 'circle', 'n'],
      doors: [{ ...DEFAULT_DOOR, wall: 'circle', offset: 2, width: 9, height: 5 }]
    });
    expect(dirty.area).toBe(4);
    expect(dirty.aspect).toBe(1);
    expect(dirty.wallHeight).toBe(0.5);
    expect(dirty.doors).toHaveLength(1);
    expect(dirty.doors[0].wall).toBe('s');
    expect(dirty.doors[0].width).toBeLessThanOrEqual(2);
    // La hauteur de porte est indépendante de la hauteur des murs (0,3 à 12 m).
    expect(dirty.doors[0].height).toBe(5);
    expect(dirty.doors[0].offset).toBeLessThanOrEqual(1);
    expect(dirty.hiddenWalls).toEqual(['n']);
  });

  it('accepte des murs très bas (0,5 m) sans écraser la hauteur de porte', () => {
    const low = sanitizeVenue(venue({ wallHeight: 0.5 }, { height: 2.1 }));
    expect(low.wallHeight).toBe(0.5);
    expect(low.doors[0].height).toBe(2.1);
    expect(resolveVenue(low).wallHeight).toBe(0.5);
  });

  it('borne la hauteur de porte entre 0,3 m et 12 m', () => {
    const tiny = sanitizeVenue(venue({ wallHeight: 2.6 }, { height: 0.05 }));
    expect(tiny.doors[0].height).toBe(0.3);
    const tall = sanitizeVenue(venue({ wallHeight: 2.6 }, { height: 15 }));
    expect(tall.doors[0].height).toBe(12);
    const over3 = sanitizeVenue(venue({ wallHeight: 2.6 }, { height: 3.5 }));
    expect(over3.doors[0].height).toBe(3.5);
  });

  it('passe le mur de porte à circle pour un espace circulaire', () => {
    const v = sanitizeVenue(venue({ shape: 'circle', area: 12 }, { wall: 's', offset: 0.5 }));
    expect(v.doors[0].wall).toBe('circle');
  });

  it('ramène l’offset dans la plage valide du mur rectangulaire', () => {
    const v = sanitizeVenue(venue({ shape: 'rect', area: 16, aspect: 1 }, { offset: 0, width: 0.9 }));
    const rv = resolveVenue(v);
    const range = getDoorOffsetRange(rv, v.doors[0]);
    expect(v.doors[0].offset).toBeCloseTo(range.min, 3);
  });

  it('accepte jusqu’à 8 entrées et un très grand espace (Ø 100 m)', () => {
    const big = sanitizeVenue(
      venue(
        { shape: 'circle', area: Math.PI * 50 * 50, aspect: 1 },
        { wall: 'circle', offset: 0.2, width: 3, height: 2.5 }
      )
    );
    expect(big.area).toBeCloseTo(Math.PI * 2500, 1);
    expect(resolveVenue(big).radius).toBeCloseTo(50, 2);

    const multi = sanitizeVenue({
      ...venue({ shape: 'square', area: 400 }),
      doors: [
        { ...DEFAULT_DOOR, wall: 's', offset: 0.3 },
        { ...DEFAULT_DOOR, wall: 's', offset: 0.7 },
        { ...DEFAULT_DOOR, wall: 'n', offset: 0.5 }
      ]
    });
    expect(multi.doors).toHaveLength(3);
  });
});
