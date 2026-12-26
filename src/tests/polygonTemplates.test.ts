import { describe, expect, it } from 'vitest';
import { DEFAULT_DOOR, PolygonTemplateSpec, VenueSpec } from '../space/types';
import {
  defaultPolygonTemplate,
  polygonTemplatePoints,
  sanitizePolygonTemplate
} from '../space/geometry/polygonTemplates';
import {
  clampToRoom,
  getDoorPlacement,
  getRoomBounds,
  getRoomCenter,
  getVenueWallIds,
  getWallFrame,
  getWallLength,
  isInsideRoom,
  polygonArea,
  polygonInteriorPoint,
  resolveVenue
} from '../space/geometry/room';

function venueFor(template: PolygonTemplateSpec): VenueSpec {
  const points = polygonTemplatePoints(template);
  return {
    shape: 'polygon',
    area: polygonArea(points),
    aspect: 1,
    wallHeight: 2.8,
    doors: [{ ...DEFAULT_DOOR, wall: 'edge-0', offset: 0.5 }],
    floor: 'concrete',
    walls: 'white',
    hiddenWalls: [],
    polygonPoints: points,
    polygonSides: points.length,
    polygonTemplate: template
  };
}

describe('modèles de pièces en L, U, T', () => {
  it('L du client : 20 m entrée, 40 m dos, 50 m long, retour 20 m', () => {
    const template = defaultPolygonTemplate('l');
    expect(template).toMatchObject({
      kind: 'l',
      entryWidth: 20,
      backWidth: 40,
      length: 50,
      backDepth: 20
    });
    const points = polygonTemplatePoints(template);
    expect(points).toHaveLength(6);
    expect(polygonArea(points)).toBeCloseTo(1400, 2);
    const rv = resolveVenue(venueFor(template));
    expect(rv.polygonPoints).toHaveLength(6);
    expect(rv.area).toBeCloseTo(1400, 1);
    expect(rv.width).toBeCloseTo(40, 2);
    expect(rv.depth).toBeCloseTo(50, 2);
    expect(rv.perimeter).toBeCloseTo(180, 1);
    const walls = getVenueWallIds(rv);
    expect(walls).toHaveLength(6);
    // Le côté 1 est l'entrée : largeur 20 m, au bas du plan, normale vers l'intérieur.
    expect(getWallLength(rv, 'edge-0')).toBeCloseTo(20, 2);
    const frame = getWallFrame(rv, 'edge-0');
    expect(frame.inward[0]).toBeCloseTo(0, 3);
    expect(frame.inward[1]).toBeCloseTo(-1, 3);
    const door = getDoorPlacement(rv);
    expect(door.wall).toBe('edge-0');
    expect(door.start).toBeGreaterThan(0);
    expect(door.end).toBeLessThan(20);
    // Le creux du L reste hors de la pièce ; la jambe et la barre sont dedans.
    const raw = polygonTemplatePoints(template);
    const c = polygonInteriorPoint(raw);
    expect(isInsideRoom(rv, 30 - c.x, 35 - c.z)).toBe(false);
    expect(isInsideRoom(rv, 10 - c.x, 40 - c.z)).toBe(true);
    expect(isInsideRoom(rv, 30 - c.x, 10 - c.z)).toBe(true);
    const center = getRoomCenter(rv);
    expect(isInsideRoom(rv, center.x, center.z, 0.05)).toBe(true);
    // Un point dans le creux est ramené à l'intérieur.
    const [cx, cz] = clampToRoom(rv, 30 - c.x, 35 - c.z, 0.2);
    expect(isInsideRoom(rv, cx, cz, 0.05)).toBe(true);
  });

  it('L avec retour à gauche reste un L valide, entrée en bas', () => {
    const t = sanitizePolygonTemplate({ ...defaultPolygonTemplate('l'), flip: true });
    const points = polygonTemplatePoints(t);
    expect(points).toHaveLength(6);
    expect(polygonArea(points)).toBeCloseTo(1400, 2);
    const rv = resolveVenue(venueFor(t));
    expect(rv.width).toBeCloseTo(40, 2);
    expect(rv.depth).toBeCloseTo(50, 2);
    expect(getWallLength(rv, 'edge-0')).toBeCloseTo(20, 2);
    const frame = getWallFrame(rv, 'edge-0');
    expect(frame.inward[1]).toBeCloseTo(-1, 3);
  });

  it('modèle en U : 8 côtés, creux ouvert côté entrée, centre intérieur', () => {
    const t = defaultPolygonTemplate('u');
    const points = polygonTemplatePoints(t);
    expect(points).toHaveLength(8);
    expect(polygonArea(points)).toBeCloseTo(736, 2);
    const rv = resolveVenue(venueFor(t));
    expect(rv.width).toBeCloseTo(24, 2);
    expect(rv.depth).toBeCloseTo(40, 2);
    expect(getVenueWallIds(rv)).toHaveLength(8);
    expect(getWallLength(rv, 'edge-0')).toBeCloseTo(8, 2);
    // Le centroïde d'un U tombe dans le creux : le centre retenu doit être intérieur.
    expect(isInsideRoom(rv, 0, 0)).toBe(true);
    const center = getRoomCenter(rv);
    expect(isInsideRoom(rv, center.x, center.z, 0.05)).toBe(true);
    const raw = polygonTemplatePoints(t);
    const c = polygonInteriorPoint(raw);
    expect(isInsideRoom(rv, 12 - c.x, 25 - c.z)).toBe(false);
    const [cx, cz] = clampToRoom(rv, 12 - c.x, 25 - c.z, 0.2);
    expect(isInsideRoom(rv, cx, cz, 0.05)).toBe(true);
  });

  it('modèle en T : 8 côtés, tige centrée, entrée en bas de la tige', () => {
    const t = defaultPolygonTemplate('t');
    const points = polygonTemplatePoints(t);
    expect(points).toHaveLength(8);
    expect(polygonArea(points)).toBeCloseTo(932, 2);
    const rv = resolveVenue(venueFor(t));
    expect(rv.width).toBeCloseTo(40, 2);
    expect(rv.depth).toBeCloseTo(45, 2);
    expect(getVenueWallIds(rv)).toHaveLength(8);
    expect(getWallLength(rv, 'edge-0')).toBeCloseTo(12, 2);
    expect(isInsideRoom(rv, 0, 0)).toBe(true);
    const raw = polygonTemplatePoints(t);
    const c = polygonInteriorPoint(raw);
    // Les coins hors de la barre et de la tige sont dehors.
    expect(isInsideRoom(rv, 5 - c.x, 35 - c.z)).toBe(false);
    expect(isInsideRoom(rv, 20 - c.x, 10 - c.z)).toBe(true);
  });

  it('borne les dimensions incohérentes sans casser la forme', () => {
    const bad = sanitizePolygonTemplate({
      kind: 'l',
      entryWidth: 50,
      backWidth: 30,
      length: 10,
      backDepth: 20
    });
    expect(bad.backWidth).toBe(30);
    expect(bad.entryWidth).toBeLessThan(bad.backWidth);
    expect(bad.backDepth).toBeLessThan(bad.length);
    const pts = polygonTemplatePoints(bad);
    expect(pts.length).toBe(6);
    expect(polygonArea(pts)).toBeGreaterThan(1);
    const u = sanitizePolygonTemplate({
      kind: 'u',
      entryWidth: 20,
      backWidth: 24,
      length: 30,
      backDepth: 10
    });
    expect(u.entryWidth).toBeLessThanOrEqual((u.backWidth - 0.5) / 2 + 1e-6);
    expect(polygonArea(polygonTemplatePoints(u))).toBeGreaterThan(1);
  });

  it('les bornes de la pièce reflètent le L et non sa boîte extérieure vide', () => {
    const rv = resolveVenue(venueFor(defaultPolygonTemplate('l')));
    const b = getRoomBounds(rv);
    expect(b.maxX - b.minX).toBeCloseTo(40, 2);
    expect(b.maxZ - b.minZ).toBeCloseTo(50, 2);
  });
});
