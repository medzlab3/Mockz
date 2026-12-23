import { describe, expect, it } from 'vitest';
import {
  clampPolygonSides,
  edgeIndex,
  edgeWallId,
  getDoorPlacement,
  getFreeSpans,
  getRoomBounds,
  getVenueWallIds,
  getWallFrame,
  getWallLength,
  isInsideRoom,
  clampToRoom,
  normalizePolygonPoints,
  polygonArea,
  polygonPerimeter,
  regularPolygonPoints,
  resolveVenue,
  sanitizeVenue
} from '../space/geometry/room';
import { DEFAULT_VENUE, DoorSpec, VenueSpec } from '../space/types';
import { autoFillRun, layoutRun, normalizeRunsForVenue } from '../space/geometry/panels';
import { entranceCarpetPlacement } from '../space/geometry/placement';
import { getViewPreset } from '../space/geometry/views';

const polygonVenue = (over: Partial<VenueSpec> = {}): VenueSpec => ({
  ...DEFAULT_VENUE,
  shape: 'polygon',
  area: 24,
  polygonSides: 5,
  polygonPoints: undefined,
  doors: [{ ...DEFAULT_VENUE.doors[0], wall: edgeWallId(0), width: 1 }],
  hiddenWalls: [],
  ...over
});

const customPoints = [
  { x: 4, z: 2 },
  { x: -3, z: 2 },
  { x: -1, z: -2 },
  { x: 3, z: -3 }
];

describe('polygone régulier (phase 1)', () => {
  it('borne le nombre de côtés entre 3 et 12', () => {
    expect(clampPolygonSides(1)).toBe(3);
    expect(clampPolygonSides(50)).toBe(12);
    expect(clampPolygonSides(undefined)).toBe(5);
  });

  it('génère un triangle/pentagone centré avec l’aire demandée', () => {
    for (const n of [3, 5, 8, 12]) {
      const pts = regularPolygonPoints(n, 36);
      expect(pts).toHaveLength(n);
      expect(polygonArea(pts)).toBeCloseTo(36, 1);
      const avgX = pts.reduce((s, p) => s + p.x, 0) / n;
      const avgZ = pts.reduce((s, p) => s + p.z, 0) / n;
      expect(avgX).toBeCloseTo(0, 2);
      expect(avgZ).toBeCloseTo(0, 2);
    }
  });

  it('résout les murs edge-N, leurs longueurs égales et normales entrantes', () => {
    const rv = resolveVenue(polygonVenue({ polygonSides: 5 }));
    expect(rv.shape).toBe('polygon');
    expect(rv.polygonPoints).toHaveLength(5);
    expect(rv.polygonSides).toBe(5);
    expect(rv.area).toBeCloseTo(24, 1);
    const walls = getVenueWallIds(rv);
    expect(walls).toEqual(['edge-0', 'edge-1', 'edge-2', 'edge-3', 'edge-4']);
    expect(edgeIndex(walls[2])).toBe(2);
    const lengths = walls.map((w) => getWallLength(rv, w));
    lengths.forEach((l) => expect(l).toBeCloseTo(lengths[0], 3));
    for (const wall of walls) {
      const f = getWallFrame(rv, wall);
      const toCenter = [-f.center[0], -f.center[1]];
      const dot = toCenter[0] * f.inward[0] + toCenter[1] * f.inward[1];
      expect(dot).toBeGreaterThan(0);
    }
  });

  it('place la porte par défaut sur le côté 0 et les panneaux sur chaque côté', () => {
    const rv = resolveVenue(polygonVenue());
    const dp = getDoorPlacement(rv);
    expect(dp.wall).toBe('edge-0');
    expect(getFreeSpans(rv, 'edge-1').length).toBeGreaterThan(0);
    const run = autoFillRun(rv, 'edge-1', {
      targetWidth: 1,
      height: 1,
      margin: 0.1,
      pillar: true,
      pillarWidth: 0.08,
      gap: 0
    });
    const layout = layoutRun(rv, run);
    expect(layout.placed.length).toBeGreaterThan(0);
    for (const p of layout.placed) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(p.width).toBeGreaterThan(0.05);
    }
  });

  it('pose le tapis à l’entrée d’un polygone vers l’intérieur', () => {
    const venue = polygonVenue();
    const rv = resolveVenue(venue);
    const spot = entranceCarpetPlacement(venue, 2, 1.2);
    expect(Number.isFinite(spot.x)).toBe(true);
    expect(isInsideRoom(rv, spot.x, spot.z, 0)).toBe(true);
  });

  it('calcule des vues caméra finies (face, dos, entrée, haut)', () => {
    const rv = resolveVenue(polygonVenue({ polygonSides: 6 }));
    for (const kind of ['top', 'face', 'entrance', 'back', 'perspective'] as const) {
      const v = getViewPreset(rv, kind, 1.6);
      expect(v.position.every((n) => Number.isFinite(n))).toBe(true);
      expect(v.target.every((n) => Number.isFinite(n))).toBe(true);
    }
  });

  it('sanitizeVenue conserve les côtés et nettoie une porte sur un mur invalide', () => {
    const venue = sanitizeVenue(
      polygonVenue({
        polygonSides: 6,
        doors: [{ ...DEFAULT_VENUE.doors[0], wall: 'n' as DoorSpec['wall'] }]
      })
    );
    expect(venue.shape).toBe('polygon');
    expect(venue.polygonSides).toBe(6);
    expect(venue.doors[0].wall).toBe('edge-0');
    expect(venue.polygonPoints).toBeUndefined();
  });
});

describe('polygone personnalisé (phase 2)', () => {
  it('normalise les sommets (ordre horaire, centré, sans doublon)', () => {
    const reversed = [...customPoints].reverse();
    const norm = normalizePolygonPoints(reversed);
    expect(norm).not.toBeNull();
    expect(norm!).toHaveLength(4);
    // recentré autour de (0,0)
    const avgX = norm!.reduce((s, p) => s + p.x, 0) / 4;
    const avgZ = norm!.reduce((s, p) => s + p.z, 0) / 4;
    expect(Math.abs(avgX)).toBeLessThan(0.5);
    expect(Math.abs(avgZ)).toBeLessThan(0.5);
    expect(normalizePolygonPoints([{ x: 0, z: 0 }, { x: 1, z: 0 }])).toBeNull();
  });

  it('reproduit une parcelle irrégulière avec côtés de longueurs différentes', () => {
    const venue = sanitizeVenue(polygonVenue({ polygonPoints: customPoints, polygonSides: 4 }));
    expect(venue.polygonPoints).toHaveLength(4);
    expect(venue.area).toBeGreaterThan(4);
    const rv = resolveVenue(venue);
    const walls = getVenueWallIds(rv);
    expect(walls).toHaveLength(4);
    const lengths = walls.map((w) => getWallLength(rv, w));
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeGreaterThan(0.5);
    expect(rv.perimeter).toBeCloseTo(polygonPerimeter(rv.polygonPoints!), 2);
    expect(rv.area).toBeCloseTo(polygonArea(rv.polygonPoints!), 2);
    // porte par défaut sur le premier côté, panneaux possibles sur les autres
    expect(getDoorPlacement(rv).wall).toBe('edge-0');
    for (const w of walls.slice(1)) {
      expect(getWallFrame(rv, w).length).toBeGreaterThan(0.5);
    }
  });

  it('teste l’intérieur et borne un point extérieur dans le polygone', () => {
    const rv = resolveVenue(
      sanitizeVenue(polygonVenue({ polygonPoints: customPoints, polygonSides: 4 }))
    );
    expect(isInsideRoom(rv, 0, 0)).toBe(true);
    expect(isInsideRoom(rv, 90, 90)).toBe(false);
    const b = getRoomBounds(rv);
    expect(b.maxX - b.minX).toBeGreaterThan(1);
    const [cx, cz] = clampToRoom(rv, 90, 90, 0.2);
    expect(isInsideRoom(rv, cx, cz, 0.05)).toBe(true);
  });

  it('normalise les runs de panneaux vers les côtés d’un polygone', () => {
    const venue = sanitizeVenue(polygonVenue({ polygonSides: 5 }));
    const rv = resolveVenue(venue);
    const runs = normalizeRunsForVenue(
      [
        { ...autoFillRun(rv, 's', { targetWidth: 1, height: 1, margin: 0.1, pillar: false, pillarWidth: 0.08, gap: 0 }), wall: 's' },
        { ...autoFillRun(rv, 'n', { targetWidth: 1, height: 1, margin: 0.1, pillar: false, pillarWidth: 0.08, gap: 0 }), wall: 'n' }
      ],
      venue
    );
    expect(runs.length).toBeGreaterThan(0);
    for (const r of runs) {
      expect(getVenueWallIds(rv)).toContain(r.wall);
    }
  });

  it('retire les sommets personnalisés quand on repasse en rectangle', () => {
    const venue = sanitizeVenue({
      ...polygonVenue({ polygonPoints: customPoints, polygonSides: 4 }),
      shape: 'rect',
      area: 24,
      aspect: 1.5
    });
    expect(venue.shape).toBe('rect');
    expect(venue.polygonPoints).toBeUndefined();
    expect(venue.polygonSides).toBeUndefined();
  });
});
