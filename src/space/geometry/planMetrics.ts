import { figureHeadcount } from '../furniture';
import type {
  AnnexSpace,
  FreePanelItem,
  FurnitureItem,
  SpaceZone,
  WallId
} from '../types';
import type { ResolvedVenue } from './room';
import { getDoorWorld, getVenueWallIds, getWallLength } from './room';
import { furnitureShortLabel } from '../furnitureLabels';

/** Point du sol en mètres (x vers la droite, z vers le bas du plan). */
export interface Pt {
  x: number;
  z: number;
}

/** Surface conseillée par personne debout (m²) pour estimer une capacité. */
export const STANDING_M2_PER_PERSON = 1.5;
/** Nombre de places assises par élément (hors chaises de table). */
export const SEAT_SPOTS: Partial<Record<FurnitureItem['kind'], number>> = { bench: 3 };
/** Largeur minimale considérée comme un passage entre deux éléments (m). */
export const PASSAGE_MIN_GAP = 0.45;

/** Revêtements au sol : ils n'occupent pas la surface et ne bloquent pas les passages. */
const FLOOR_COVERINGS = new Set<FurnitureItem['kind']>([
  'carpet',
  'road',
  'pavement',
  'grass',
  'decking',
  'gravel',
  'slabs',
  'curb'
]);

export function wallDisplayName(wall: WallId): string {
  if (wall === 'n') return 'Mur nord';
  if (wall === 'e') return 'Mur est';
  if (wall === 's') return 'Mur sud';
  if (wall === 'w') return 'Mur ouest';
  if (wall === 'circle') return 'Périmètre';
  const idx = Number(String(wall).replace('edge-', ''));
  return Number.isFinite(idx) ? `Côté ${idx + 1}` : 'Mur';
}

/** Coins d'un rectangle orienté (rotation autour de Y, convention three.js). */
export function rectCorners(x: number, z: number, w: number, d: number, rot = 0): Pt[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const hw = w / 2;
  const hd = d / 2;
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd]
  ].map(([lx, lz]) => ({
    x: x + lx * c + lz * s,
    z: z - lx * s + lz * c
  }));
}

export function circleCorners(x: number, z: number, r: number, segments = 24): Pt[] {
  const n = Math.max(8, segments);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
  });
}

/** Contour du sol de la pièce (rect, cercle ou polygone). */
export function venuePolygon(rv: ResolvedVenue): Pt[] {
  if (rv.shape === 'circle') return circleCorners(0, 0, rv.radius, 36);
  if (rv.shape === 'polygon' && rv.polygonPoints && rv.polygonPoints.length >= 3) {
    return rv.polygonPoints.map((p) => ({ x: p.x, z: p.z }));
  }
  return rectCorners(0, 0, rv.width, rv.depth, 0);
}

export function pointSegmentDistance(p: Pt, a: Pt, b: Pt): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const len2 = vx * vx + vz * vz;
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.z - a.z);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / len2));
  return Math.hypot(p.x - (a.x + t * vx), p.z - (a.z + t * vz));
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
}

function segmentsIntersect(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  return false;
}

export function pointInPolygon(poly: Pt[], p: Pt): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    const hits =
      a.z > p.z !== b.z > p.z &&
      p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z || 1e-12) + a.x;
    if (hits) inside = !inside;
  }
  return inside;
}

/** Distance minimale entre deux polygones (0 s'ils se touchent ou se chevauchent). */
export function polygonDistance(a: Pt[], b: Pt[]): number {
  if (a.length === 0 || b.length === 0) return Infinity;
  for (const p of a) if (pointInPolygon(b, p)) return 0;
  for (const p of b) if (pointInPolygon(a, p)) return 0;
  for (let i = 0; i < a.length; i += 1) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j += 1) {
      const b1 = b[j];
      const b2 = b[(j + 1) % b.length];
      if (segmentsIntersect(a1, a2, b1, b2)) return 0;
    }
  }
  let best = Infinity;
  for (let i = 0; i < a.length; i += 1) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    for (const p of b) best = Math.min(best, pointSegmentDistance(p, a1, a2));
  }
  for (let j = 0; j < b.length; j += 1) {
    const b1 = b[j];
    const b2 = b[(j + 1) % b.length];
    for (const p of a) best = Math.min(best, pointSegmentDistance(p, b1, b2));
  }
  return best;
}

export function pointToPolygonDistance(p: Pt, poly: Pt[]): number {
  if (poly.length === 0) return Infinity;
  if (pointInPolygon(poly, p)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    best = Math.min(best, pointSegmentDistance(p, poly[i], poly[(i + 1) % poly.length]));
  }
  return best;
}

/** Distance d'un contour au bord d'un autre (sans compter l'intérieur). */
export function polygonBoundaryDistance(a: Pt[], b: Pt[]): number {
  for (let i = 0; i < a.length; i += 1) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j += 1) {
      if (segmentsIntersect(a1, a2, b[j], b[(j + 1) % b.length])) return 0;
    }
  }
  let best = Infinity;
  for (const p of a) {
    for (let j = 0; j < b.length; j += 1) {
      best = Math.min(best, pointSegmentDistance(p, b[j], b[(j + 1) % b.length]));
    }
  }
  return best;
}

function isRoundTable(item: FurnitureItem): boolean {
  return item.kind === 'table' && (item.tableShape ?? 'rect') === 'round';
}

function isRoundCarpet(item: FurnitureItem): boolean {
  return item.kind === 'carpet' && item.carpetShape === 'round';
}

/** Emprise au sol d'un meuble (m²), 0 pour les revêtements de sol. */
export function furnitureFootprint(item: FurnitureItem): number {
  if (FLOOR_COVERINGS.has(item.kind)) return 0;
  if (isRoundTable(item)) return Math.PI * (item.width / 2) * (item.width / 2);
  if (item.kind === 'table' && item.tableShape === 'oval') {
    return Math.PI * (item.width / 2) * (item.depth / 2);
  }
  if (isRoundCarpet(item)) return 0;
  return Math.max(0, item.width) * Math.max(0, item.depth);
}

/** Contour au sol d'un meuble (cercle pour les tables rondes, rectangle orienté sinon). */
export function furniturePolygon(item: FurnitureItem): Pt[] {
  if (isRoundTable(item)) return circleCorners(item.x, item.z, item.width / 2);
  if (isRoundCarpet(item)) return circleCorners(item.x, item.z, Math.min(item.width, item.depth) / 2);
  return rectCorners(item.x, item.z, Math.max(0.05, item.width), Math.max(0.05, item.depth), item.rotation);
}

export interface Obstacle {
  id: string;
  name: string;
  polygon: Pt[];
}

export interface WallMeasure {
  wall: WallId;
  label: string;
  length: number;
}

export interface GapMeasure {
  meters: number;
  a: string;
  b: string;
}

export interface DoorClearance {
  label: string;
  /** null quand rien ne se trouve devant l'entrée. */
  meters: number | null;
  nearest: string | null;
}

export interface ZoneMeasure {
  id: string;
  name: string;
  color: string;
  area: number;
}

export interface PlanMetrics {
  area: number;
  annexArea: number;
  wallLengths: WallMeasure[];
  perimeter: number;
  occupied: number;
  free: number;
  occupancy: number;
  people: number;
  capacity: number;
  density: number | null;
  zonesArea: number;
  zoneMeasures: ZoneMeasure[];
  obstaclesCount: number;
  narrowestGap: GapMeasure | null;
  wallClearance: GapMeasure | null;
  doorClearances: DoorClearance[];
}

export interface PlanMetricsInput {
  rv: ResolvedVenue;
  annexes?: AnnexSpace[];
  furniture?: FurnitureItem[];
  freePanels?: FreePanelItem[];
  zones?: SpaceZone[];
  /** Ratio d'occupation debout (m²/personne), 1,5 par défaut, borné de 0,5 à 2. */
  standingM2PerPerson?: number;
}

/** Mesures du plan : surfaces, effectif, capacité, passages et dégagements. */
export function computePlanMetrics(input: PlanMetricsInput): PlanMetrics {
  const { rv } = input;
  const furniture = (input.furniture ?? []).filter((f) => !f.hidden);
  const freePanels = (input.freePanels ?? []).filter((f) => !f.hidden);
  const zones = input.zones ?? [];
  const roomPoly = venuePolygon(rv);

  const wallLengths: WallMeasure[] = getVenueWallIds(rv).map((wall) => ({
    wall,
    label: wallDisplayName(wall),
    length: getWallLength(rv, wall)
  }));

  let occupied = 0;
  let people = 0;
  const obstacles: Obstacle[] = [];
  for (const item of furniture) {
    const fp = furnitureFootprint(item);
    occupied += fp;
    if (item.kind === 'figure') people += figureHeadcount(item.variant);
    if (item.kind === 'table') people += Math.max(0, item.chairs ?? 0);
    else people += SEAT_SPOTS[item.kind] ?? 0;
    if (FLOOR_COVERINGS.has(item.kind)) continue;
    const poly = furniturePolygon(item);
    if (!pointInPolygon(roomPoly, { x: item.x, z: item.z })) continue;
    obstacles.push({ id: item.id, name: furnitureShortLabel(item), polygon: poly });
  }
  for (const item of freePanels) {
    occupied += Math.max(0, item.width) * Math.max(0.05, item.depth);
    if (!pointInPolygon(roomPoly, { x: item.x, z: item.z })) continue;
    obstacles.push({
      id: item.id,
      name: item.label || 'Panneau libre',
      polygon: rectCorners(item.x, item.z, Math.max(0.05, item.width), Math.max(0.05, item.depth), item.rotation)
    });
  }

  let narrowestGap: GapMeasure | null = null;
  for (let i = 0; i < obstacles.length; i += 1) {
    for (let j = i + 1; j < obstacles.length; j += 1) {
      const gap = polygonDistance(obstacles[i].polygon, obstacles[j].polygon);
      if (gap < PASSAGE_MIN_GAP) continue;
      if (!narrowestGap || gap < narrowestGap.meters) {
        narrowestGap = { meters: gap, a: obstacles[i].name, b: obstacles[j].name };
      }
    }
  }

  let wallClearance: GapMeasure | null = null;
  for (const ob of obstacles) {
    const dist = polygonBoundaryDistance(ob.polygon, roomPoly);
    if (!wallClearance || dist < wallClearance.meters) {
      wallClearance = { meters: dist, a: ob.name, b: '' };
    }
  }

  const doorClearances: DoorClearance[] = (rv.doors ?? []).map((door, i) => {
    const world = getDoorWorld(rv, door);
    const point = { x: world.x, z: world.z };
    let best: { meters: number; name: string } | null = null;
    for (const ob of obstacles) {
      const dist = pointToPolygonDistance(point, ob.polygon);
      if (!best || dist < best.meters) best = { meters: dist, name: ob.name };
    }
    return {
      label: (rv.doors?.length ?? 0) > 1 ? `Entrée ${i + 1}` : 'Entrée',
      meters: best ? best.meters : null,
      nearest: best ? best.name : null
    };
  });

  const area = Math.max(0, rv.area);
  const free = Math.max(0, area - occupied);
  const ratioRaw = input.standingM2PerPerson;
  const ratio =
    typeof ratioRaw === 'number' && Number.isFinite(ratioRaw)
      ? Math.max(0.5, Math.min(2, ratioRaw))
      : STANDING_M2_PER_PERSON;
  const capacity = Math.floor(area / ratio);
  const annexArea = (input.annexes ?? []).reduce((sum, a) => sum + Math.max(0, a.area), 0);
  const zoneMeasures: ZoneMeasure[] = zones.map((z) => ({
    id: z.id,
    name: z.name,
    color: z.color,
    area: Math.max(0, z.width) * Math.max(0, z.depth)
  }));

  return {
    area,
    annexArea,
    wallLengths,
    perimeter: rv.perimeter,
    occupied,
    free,
    occupancy: area > 0 ? Math.min(1, occupied / area) : 0,
    people,
    capacity,
    density: people > 0 ? area / people : null,
    zonesArea: zoneMeasures.reduce((s, z) => s + z.area, 0),
    zoneMeasures,
    obstaclesCount: obstacles.length,
    narrowestGap,
    wallClearance,
    doorClearances
  };
}
