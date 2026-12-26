import { DoorDesign, DoorSpec, PolygonPoint, SpaceShape, VenueSpec, WallId } from '../types';
import { DEFAULT_DOOR } from '../types';
import { polygonTemplatePoints, sanitizePolygonTemplate } from './polygonTemplates';

// ─────────────────────────────────────────────────────────────
//  Géométrie pure de la pièce — aucune dépendance Three.js
// ─────────────────────────────────────────────────────────────

/** Bornes de liberté de l'éditeur (1 unité = 1 m). */
export const LIMITS = {
  areaMin: 4,
  areaMax: 12000,
  aspectMin: 0.2,
  aspectMax: 5,
  wallHeightMin: 0.5,
  wallHeightMax: 12,
  doorWidthMin: 0.3,
  doorWidthMax: 30,
  doorHeightMin: 0.3,
  doorHeightMax: 12,
  doorSvgHeightMin: 0.8,
  doorSvgHeightMax: 12,
  maxDoors: 8,
  panelSizeMin: 0.05,
  panelWidthMax: 30,
  panelHeightMax: 15
};

export interface ResolvedVenue {
  shape: SpaceShape;
  width: number;
  depth: number;
  radius: number;
  wallHeight: number;
  area: number;
  aspect: number;
  perimeter: number;
  /** Sommets du polygone (mètres, centre 0,0), pour shape === 'polygon' */
  polygonPoints?: PolygonPoint[];
  /** Nombre de côtés du polygone régulier ou personnalisé */
  polygonSides?: number;
  /** Toutes les entrées */
  doors: DoorSpec[];
  /** Entrée principale (première) — raccourci pratique */
  door: DoorSpec;
  floor: VenueSpec['floor'];
  walls: VenueSpec['walls'];
  hiddenWalls: WallId[];
}

export interface WallFrame {
  wall: WallId;
  length: number;
  /** Point monde (x, z) au début du mur (s = 0), sur la face intérieure */
  origin: [number, number];
  tangent: [number, number];
  /** Normale entrante (vers l'intérieur de la pièce) */
  inward: [number, number];
  rotationY: number;
  center: [number, number];
}

export interface DoorPlacement {
  wall: WallId;
  isCircle: boolean;
  /** Position le long du mur (rect) ou longueur d'arc (cercle) */
  center: number;
  start: number;
  end: number;
  width: number;
  height: number;
  /** Angle au centre pour le cercle (radians, 0 = nord, sens horaire depuis le nord) */
  theta?: number;
  halfArc?: number;
}

export interface CirclePoint {
  x: number;
  z: number;
  tangent: [number, number];
  inward: [number, number];
  rotationY: number;
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const round = (v: number, decimals = 3) => {
  const f = Math.pow(10, decimals);
  return Math.round(v * f) / f;
};

function computeDims(shape: SpaceShape, area: number, aspect: number) {
  if (shape === 'rect') {
    const width = Math.sqrt(area * aspect);
    const depth = Math.sqrt(area / aspect);
    return { width, depth, radius: 0, perimeter: 2 * (width + depth) };
  }
  if (shape === 'square') {
    const width = Math.sqrt(area);
    return { width, depth: width, radius: 0, perimeter: 4 * width };
  }
  const radius = Math.sqrt(area / Math.PI);
  return { width: radius * 2, depth: radius * 2, radius, perimeter: 2 * Math.PI * radius };
}

// ── Polygones (réguliers & personnalisés) ────────────────────

export const POLYGON_MIN_SIDES = 3;
export const POLYGON_MAX_SIDES = 12;
export const POLYGON_DEFAULT_SIDES = 5;

export function clampPolygonSides(value: number | undefined): number {
  const n = Math.round(Number.isFinite(value) ? (value as number) : POLYGON_DEFAULT_SIDES);
  return clamp(n, POLYGON_MIN_SIDES, POLYGON_MAX_SIDES);
}

export function edgeWallId(index: number): WallId {
  return `edge-${index}` as WallId;
}

export function edgeIndex(wall: WallId): number {
  return typeof wall === 'string' && wall.startsWith('edge-') ? Number(wall.slice(5)) : -1;
}

/** Sommets d'un polygone régulier (n côtés) d'aire donnée, centré, côté sud à plat (edge-0). */
export function regularPolygonPoints(sides: number, area: number): PolygonPoint[] {
  const n = clampPolygonSides(sides);
  const safeArea = Math.max(0.01, area);
  const R = Math.sqrt((2 * safeArea) / (n * Math.sin((2 * Math.PI) / n)));
  const start = Math.PI - Math.PI / n;
  return Array.from({ length: n }, (_, k) => {
    const theta = start + (k * 2 * Math.PI) / n;
    return { x: round(R * Math.sin(theta), 4), z: round(-R * Math.cos(theta), 4) };
  });
}

export function polygonSignedArea(points: PolygonPoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

export function polygonArea(points: PolygonPoint[]): number {
  return Math.abs(polygonSignedArea(points));
}

export function polygonPerimeter(points: PolygonPoint[]): number {
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

export function polygonCentroid(points: PolygonPoint[]): PolygonPoint {
  const sa = polygonSignedArea(points);
  if (Math.abs(sa) < 1e-6) {
    const n = Math.max(1, points.length);
    return {
      x: points.reduce((s, p) => s + p.x, 0) / n,
      z: points.reduce((s, p) => s + p.z, 0) / n
    };
  }
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.z - b.x * a.z;
    cx += (a.x + b.x) * cross;
    cz += (a.z + b.z) * cross;
  }
  return { x: cx / (6 * sa), z: cz / (6 * sa) };
}

function distancePointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/** Distance minimale d'un point aux côtés (segments) d'un polygone. */
export function distanceToPolygonEdges(points: PolygonPoint[], x: number, z: number): number {
  let min = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    min = Math.min(min, distancePointToSegment(x, z, a.x, a.z, b.x, b.z));
  }
  return min;
}

/**
 * Point intérieur sûr d'un polygone (même non convexe en L, U ou T).
 * Le centroïde d'un U tombe dans le creux : on échantillonne alors la
 * boîte englobante et on garde le point intérieur le plus dégagé des bords.
 */
export function polygonInteriorPoint(points: PolygonPoint[]): PolygonPoint {
  if (!Array.isArray(points) || points.length < 3) return { x: 0, z: 0 };
  const c = polygonCentroid(points);
  if (pointInPolygon(points, c.x, c.z) && distanceToPolygonEdges(points, c.x, c.z) > 0.02) {
    return c;
  }
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  let best: PolygonPoint | null = null;
  let bestScore = -Infinity;
  const N = 24;
  for (let i = 0; i < N; i += 1) {
    for (let j = 0; j < N; j += 1) {
      const x = minX + ((i + 0.5) / N) * (maxX - minX);
      const z = minZ + ((j + 0.5) / N) * (maxZ - minZ);
      if (!pointInPolygon(points, x, z)) continue;
      const clearance = distanceToPolygonEdges(points, x, z);
      const score = clearance - 0.001 * Math.hypot(x - c.x, z - c.z);
      if (score > bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }
  }
  return best ?? c;
}

/** Centre d'intérêt d'une pièce : toujours à l'intérieur, même en L ou en U. */
export function getRoomCenter(rv: ResolvedVenue): PolygonPoint {
  if (rv.shape === 'polygon' && rv.polygonPoints && rv.polygonPoints.length >= 3) {
    return polygonInteriorPoint(rv.polygonPoints);
  }
  return { x: 0, z: 0 };
}

/** Nettoie un polygone personnalisé : ordre horaire, centré, aire non nulle. */
export function normalizePolygonPoints(raw: PolygonPoint[] | undefined): PolygonPoint[] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  let points: PolygonPoint[] = [];
  for (const p of raw) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
    const next = { x: round(clamp(p.x, -120, 120), 3), z: round(clamp(p.z, -120, 120), 3) };
    const prev = points[points.length - 1];
    if (prev && Math.hypot(next.x - prev.x, next.z - prev.z) < 0.01) continue;
    points.push(next);
  }
  if (points.length > POLYGON_MAX_SIDES) points = points.slice(0, POLYGON_MAX_SIDES);
  if (points.length < 3) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (Math.hypot(first.x - last.x, first.z - last.z) < 0.01) points.pop();
  if (points.length < 3) return null;
  if (polygonSignedArea(points) < 0) points.reverse();
  if (polygonArea(points) < 0.05) return null;
  const c = polygonInteriorPoint(points);
  return points.map((p) => ({ x: round(p.x - c.x, 3), z: round(p.z - c.z, 3) }));
}

export function resolvePolygonPoints(
  shape: SpaceShape,
  sides: number | undefined,
  custom: PolygonPoint[] | undefined,
  area: number
): { points: PolygonPoint[]; sides: number; custom: boolean } {
  const n = clampPolygonSides(sides);
  if (shape === 'polygon') {
    const normalized = normalizePolygonPoints(custom);
    if (normalized) {
      return { points: normalized, sides: normalized.length, custom: true };
    }
    const pts = regularPolygonPoints(n, area);
    return { points: pts, sides: n, custom: false };
  }
  return { points: [], sides: n, custom: false };
}

function sanitizeOneDoor(
  raw: Partial<DoorSpec> | undefined,
  shape: SpaceShape,
  wallLength: (wall: WallId) => number,
  validWalls: WallId[]
): DoorSpec {
  const src = raw ?? {};
  let wall: WallId = (src.wall as WallId) ?? (shape === 'polygon' ? edgeWallId(0) : 's');
  if (shape === 'circle') wall = 'circle';
  else if (!validWalls.includes(wall)) wall = shape === 'polygon' ? validWalls[0] : 's';

  const len = wallLength(wall);
  const maxW = Math.max(LIMITS.doorWidthMin, Math.min(len - 0.24, LIMITS.doorWidthMax));
  const width = clamp(round(src.width ?? DEFAULT_DOOR.width, 2), LIMITS.doorWidthMin, maxW);
  const height = clamp(
    round(src.height ?? DEFAULT_DOOR.height, 2),
    LIMITS.doorHeightMin,
    LIMITS.doorHeightMax
  );

  const design: DoorDesign = (
    ['frame', 'portal', 'arch', 'tower', 'svg'] as DoorDesign[]
  ).includes(src.design as DoorDesign)
    ? (src.design as DoorDesign)
    : 'frame';
  const color = /^#[0-9a-fA-F]{6}$/.test(src.color || '') ? (src.color as string) : '#ffc300';
  const textColor = /^#[0-9a-fA-F]{6}$/.test(src.textColor || '')
    ? (src.textColor as string)
    : '#17130c';

  return {
    wall,
    offset: clamp(src.offset ?? 0.5, 0, 1),
    width,
    height,
    design,
    color,
    sign: typeof src.sign === 'string' ? src.sign.slice(0, 42) : '',
    textColor,
    signAssetId:
      typeof src.signAssetId === 'string' && src.signAssetId ? src.signAssetId : null,
    svgAssetId: typeof src.svgAssetId === 'string' && src.svgAssetId ? src.svgAssetId : null,
    svgHeight: clamp(
      round(src.svgHeight ?? 2.6, 2),
      LIMITS.doorSvgHeightMin,
      LIMITS.doorSvgHeightMax
    )
  };
}

function extractRawDoors(v: VenueSpec): Array<Partial<DoorSpec>> {
  const legacy = v as unknown as { door?: DoorSpec };
  if (Array.isArray(v.doors) && v.doors.length > 0) return v.doors;
  if (legacy.door) return [legacy.door];
  return [DEFAULT_DOOR];
}

/** Murs structurels existants pour une forme donnée (cercle = un seul mur continu). */
export function getWallIdsForShape(shape: SpaceShape, polygonSides = POLYGON_DEFAULT_SIDES): WallId[] {
  if (shape === 'circle') return ['circle'];
  if (shape === 'polygon') {
    const n = clampPolygonSides(polygonSides);
    return Array.from({ length: n }, (_, i) => edgeWallId(i));
  }
  return ['n', 'e', 's', 'w'];
}

/** Murs d'une pièce résolue (polygone = un mur par côté, cercle = un mur continu). */
export function getVenueWallIds(venue: VenueSpec | ResolvedVenue): WallId[] {
  if (venue.shape === 'circle') return ['circle'];
  if (venue.shape === 'polygon') {
    const count =
      venue.polygonPoints && venue.polygonPoints.length >= 3
        ? venue.polygonPoints.length
        : clampPolygonSides(venue.polygonSides);
    return Array.from({ length: count }, (_, i) => edgeWallId(i));
  }
  return ['n', 'e', 's', 'w'];
}

export function resolveVenue(v: VenueSpec): ResolvedVenue {
  const rawArea = Math.max(0.1, v.area);
  const aspect = v.aspect > 0 ? v.aspect : 1;
  let dims: { width: number; depth: number; radius: number; perimeter: number };
  let area = rawArea;
  let polygonPoints: PolygonPoint[] | undefined;
  let polygonSides: number | undefined;

  if (v.shape === 'polygon') {
    const resolved = resolvePolygonPoints(v.shape, v.polygonSides, v.polygonPoints, rawArea);
    polygonPoints = resolved.points;
    polygonSides = resolved.sides;
    const xs = polygonPoints.map((p) => p.x);
    const zs = polygonPoints.map((p) => p.z);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const width = Math.max(0.2, maxX - minX);
    const depth = Math.max(0.2, maxZ - minZ);
    const radius = Math.max(0.1, ...polygonPoints.map((p) => Math.hypot(p.x, p.z)));
    const perimeter = polygonPerimeter(polygonPoints);
    area = polygonArea(polygonPoints);
    dims = { width, depth, radius, perimeter };
  } else {
    dims = computeDims(v.shape, rawArea, aspect);
  }

  const wallHeight = clamp(v.wallHeight, LIMITS.wallHeightMin, LIMITS.wallHeightMax);
  const wallLen = (wall: WallId) => {
    if (v.shape === 'circle') return dims.perimeter;
    if (v.shape === 'polygon' && polygonPoints) {
      const idx = edgeIndex(wall);
      const n = polygonPoints.length;
      if (idx >= 0 && idx < n) {
        const a = polygonPoints[idx];
        const b = polygonPoints[(idx + 1) % n];
        return Math.hypot(b.x - a.x, b.z - a.z);
      }
      return dims.perimeter;
    }
    return wall === 'n' || wall === 's' ? dims.width : dims.depth;
  };

  const validWalls =
    v.shape === 'polygon' && polygonPoints
      ? polygonPoints.map((_, i) => edgeWallId(i))
      : getWallIdsForShape(v.shape);
  const raw = extractRawDoors(v);
  const doors = raw
    .slice(0, LIMITS.maxDoors)
    .map((d) => sanitizeOneDoor(d, v.shape, wallLen, validWalls));
  if (doors.length === 0) doors.push(sanitizeOneDoor(DEFAULT_DOOR, v.shape, wallLen, validWalls));

  const hiddenWalls = (Array.isArray(v.hiddenWalls) ? v.hiddenWalls : []).filter(
    (w, i, arr) => validWalls.includes(w) && arr.indexOf(w) === i
  );

  return {
    shape: v.shape,
    width: dims.width,
    depth: dims.depth,
    radius: dims.radius,
    wallHeight,
    area,
    aspect,
    perimeter: dims.perimeter,
    ...(polygonPoints ? { polygonPoints } : {}),
    ...(v.shape === 'polygon' ? { polygonSides } : {}),
    doors,
    door: doors[0],
    floor: v.floor,
    walls: v.walls,
    hiddenWalls
  };
}

export function getWallLength(rv: ResolvedVenue, wall: WallId): number {
  if (wall === 'circle' || rv.shape === 'circle') return rv.perimeter;
  if (rv.shape === 'polygon' && rv.polygonPoints) {
    const pts = rv.polygonPoints;
    const idx = edgeIndex(wall);
    if (idx >= 0 && idx < pts.length) {
      const a = pts[idx];
      const b = pts[(idx + 1) % pts.length];
      return Math.hypot(b.x - a.x, b.z - a.z);
    }
    return rv.perimeter / Math.max(1, pts.length);
  }
  if (wall === 'n' || wall === 's') return rv.width;
  return rv.depth;
}

/**
 * Repère local d'un mur : origine sur la face intérieure au début du mur,
 * X local le long du mur (tangent), Z local vers l'intérieur (inward).
 * La rotation Y associée amène +X sur la tangente et +Z sur la normale entrante.
 */
export function getWallFrame(rv: ResolvedVenue, wall: WallId): WallFrame {
  const hw = rv.width / 2;
  const hd = rv.depth / 2;

  if (rv.shape === 'polygon' && rv.polygonPoints) {
    const pts = rv.polygonPoints;
    let idx = edgeIndex(wall);
    if (idx < 0 || idx >= pts.length) idx = 0;
    const a = pts[idx];
    const b = pts[(idx + 1) % pts.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.max(0.001, Math.hypot(dx, dz));
    const tangent: [number, number] = [dx / length, dz / length];
    const inward: [number, number] = [-tangent[1], tangent[0]];
    const origin: [number, number] = [a.x, a.z];
    const rotationY = Math.atan2(-tangent[1], tangent[0]);
    const center: [number, number] = [
      origin[0] + tangent[0] * (length / 2),
      origin[1] + tangent[1] * (length / 2)
    ];
    return {
      wall: edgeWallId(idx),
      length,
      origin,
      tangent,
      inward,
      rotationY,
      center
    };
  }

  if (wall === 'circle') {
    return {
      wall,
      length: rv.perimeter,
      origin: [0, -rv.radius],
      tangent: [1, 0],
      inward: [0, 1],
      rotationY: 0,
      center: [0, -rv.radius],
    };
  }

  let origin: [number, number];
  let tangent: [number, number];
  let inward: [number, number];

  switch (wall) {
    case 'n':
      origin = [-hw, -hd];
      tangent = [1, 0];
      inward = [0, 1];
      break;
    case 's':
      origin = [hw, hd];
      tangent = [-1, 0];
      inward = [0, -1];
      break;
    case 'w':
      origin = [-hw, hd];
      tangent = [0, -1];
      inward = [1, 0];
      break;
    case 'e':
    default:
      origin = [hw, -hd];
      tangent = [0, 1];
      inward = [-1, 0];
      break;
  }

  const length = getWallLength(rv, wall);
  const rotationY = Math.atan2(-tangent[1], tangent[0]);
  const center: [number, number] = [
    origin[0] + tangent[0] * (length / 2),
    origin[1] + tangent[1] * (length / 2),
  ];

  return { wall, length, origin, tangent, inward, rotationY, center };
}

/**
 * Point du cercle pour une longueur d'arc s (0 → nord, sens horaire vu du dessus).
 * p(θ) = (r·sinθ, −r·cosθ)
 */
export function getCirclePoint(rv: ResolvedVenue, s: number): CirclePoint {
  const r = Math.max(0.001, rv.radius);
  const theta = s / r;
  const x = r * Math.sin(theta);
  const z = -r * Math.cos(theta);
  return {
    x,
    z,
    tangent: [Math.cos(theta), Math.sin(theta)],
    inward: [-Math.sin(theta), Math.cos(theta)],
    rotationY: -theta,
  };
}

export function getDoorPlacement(rv: ResolvedVenue, door: DoorSpec = rv.door): DoorPlacement {
  if (rv.shape === 'circle') {
    const width = clamp(door.width, 0.1, Math.max(0.1, rv.perimeter * 0.9));
    const theta = clamp(door.offset, 0, 1) * Math.PI * 2;
    const halfArc = width / 2 / rv.radius;
    const center = theta * rv.radius;
    return {
      wall: 'circle',
      isCircle: true,
      center,
      start: center - width / 2,
      end: center + width / 2,
      width,
      height: door.height,
      theta,
      halfArc,
    };
  }

  const wall: WallId =
    door.wall === 'circle' ? (rv.shape === 'polygon' ? edgeWallId(0) : 's') : door.wall;
  const frame = getWallFrame(rv, wall);
  const margin = 0.12;
  const w = Math.min(door.width, Math.max(0.1, frame.length - 0.02));
  const minC = Math.min(frame.length / 2, w / 2 + margin);
  const maxC = Math.max(frame.length / 2, frame.length - w / 2 - margin);
  const center = clamp(clamp(door.offset, 0, 1) * frame.length, minC, maxC);

  return {
    wall,
    isCircle: false,
    center,
    start: center - w / 2,
    end: center + w / 2,
    width: w,
    height: door.height,
  };
}

/** Positions de toutes les entrées (pratique pour le rendu / le plan). */
export function getDoorPlacements(rv: ResolvedVenue): DoorPlacement[] {
  return rv.doors.map((door) => getDoorPlacement(rv, door));
}

/** Plage valide de l'offset (0..1) pour que la porte reste dans le mur. */
export function getDoorOffsetRange(rv: ResolvedVenue, door: DoorSpec): { min: number; max: number } {
  if (rv.shape === 'circle') return { min: 0, max: 1 };
  const wall: WallId =
    door.wall === 'circle' ? (rv.shape === 'polygon' ? edgeWallId(0) : 's') : door.wall;
  const length = getWallLength(rv, wall);
  const margin = 0.12;
  const half = Math.min(length / 2, door.width / 2 + margin);
  if (length <= half * 2 + 0.01) return { min: 0.5, max: 0.5 };
  const min = half / length;
  return { min, max: 1 - min };
}

/** Débord du design d'entrée autour de l'ouverture (pour que les panneaux ne le chevauchent pas). */
export function getDoorClearance(design: DoorDesign): number {
  switch (design) {
    case 'tower':
      return 0.58;
    case 'portal':
      return 0.36;
    case 'arch':
      return 0.22;
    case 'svg':
      return 0.4;
    default:
      return 0;
  }
}

function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  const sorted = [...intervals]
    .map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1e-6) {
      last[1] = Math.max(last[1], b);
    } else {
      out.push([a, b]);
    }
  }
  return out;
}

/**
 * Segments libres d'un mur : hors de toutes les portes (et de leur décor),
 * avec la marge demandée autour des portes et aux extrémités du mur.
 */
export function getFreeSpans(
  rv: ResolvedVenue,
  wall: WallId,
  margin = 0.1
): Array<{ start: number; end: number }> {
  const length = getWallLength(rv, wall);
  const blocked: Array<[number, number]> = [];

  for (const door of rv.doors) {
    const dp = getDoorPlacement(rv, door);
    if (rv.shape === 'circle') {
      if (wall !== 'circle') continue;
      const clearance = getDoorClearance(door.design) + margin;
      const theta = dp.theta ?? 0;
      const halfArc = (dp.width / 2 + clearance) / Math.max(0.001, rv.radius);
      let a = theta - halfArc;
      let b = theta + halfArc;
      while (a < 0) {
        a += Math.PI * 2;
        b += Math.PI * 2;
      }
      while (a >= Math.PI * 2) {
        a -= Math.PI * 2;
        b -= Math.PI * 2;
      }
      const s0 = (a / (Math.PI * 2)) * length;
      const s1 = (b / (Math.PI * 2)) * length;
      if (s1 > length) {
        blocked.push([s0, length]);
        blocked.push([0, s1 - length]);
      } else {
        blocked.push([s0, s1]);
      }
    } else {
      if (dp.wall !== wall) continue;
      const clearance = getDoorClearance(door.design) + margin;
      blocked.push([dp.start - clearance, dp.end + clearance]);
    }
  }

  if (blocked.length === 0) {
    if (rv.shape === 'circle') {
      return length > margin * 2 ? [{ start: margin, end: length - margin }] : [];
    }
    const a = Math.min(margin, length / 2);
    const b = Math.max(length - margin, length / 2);
    return b - a > 0.001 ? [{ start: a, end: b }] : [];
  }

  const merged = mergeIntervals(blocked);
  const spans: Array<{ start: number; end: number }> = [];

  if (rv.shape === 'circle' && wall === 'circle') {
    const free: Array<[number, number]> = [];
    let cursor = 0;
    for (const [a, b] of merged) {
      if (a - cursor > 0.001) free.push([cursor, Math.min(a, length)]);
      cursor = Math.max(cursor, b);
    }
    if (length - cursor > 0.001) free.push([cursor, length]);
    // Fusionne l'arc qui passe par le raccord 0 / périmètre en un seul segment continu
    if (
      free.length >= 2 &&
      free[0][0] <= 1e-6 &&
      free[free.length - 1][1] >= length - 1e-6
    ) {
      const first = free.shift()!;
      const last = free.pop()!;
      free.push([last[0], first[1] + length]);
    }
    for (const [a, b] of free) {
      if (b - a > 0.001) spans.push({ start: a, end: b });
    }
    return spans;
  }

  const usableStart = Math.min(margin, length / 2);
  const usableEnd = Math.max(length - margin, length / 2);
  let cursor = usableStart;
  for (const [a, b] of merged) {
    const end = Math.min(usableEnd, a);
    if (end - cursor > 0.001) spans.push({ start: cursor, end });
    cursor = Math.max(cursor, b);
  }
  if (usableEnd - cursor > 0.001) spans.push({ start: cursor, end: usableEnd });
  return spans;
}

export interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  inradius: number;
}

export function getRoomBounds(rv: ResolvedVenue): RoomBounds {
  if (rv.shape === 'circle') {
    return {
      minX: -rv.radius,
      maxX: rv.radius,
      minZ: -rv.radius,
      maxZ: rv.radius,
      inradius: rv.radius,
    };
  }
  if (rv.shape === 'polygon' && rv.polygonPoints && rv.polygonPoints.length >= 3) {
    const pts = rv.polygonPoints;
    const xs = pts.map((p) => p.x);
    const zs = pts.map((p) => p.z);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const inradius = distanceToPolygonEdges(pts, 0, 0);
    return {
      minX,
      maxX,
      minZ,
      maxZ,
      inradius: Number.isFinite(inradius) ? Math.max(0.1, inradius) : rv.radius
    };
  }
  return {
    minX: -rv.width / 2,
    maxX: rv.width / 2,
    minZ: -rv.depth / 2,
    maxZ: rv.depth / 2,
    inradius: Math.min(rv.width, rv.depth) / 2,
  };
}

function pointInPolygon(pts: PolygonPoint[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const zi = pts[i].z;
    const xj = pts[j].x;
    const zj = pts[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isInsideRoom(rv: ResolvedVenue, x: number, z: number, inset = 0): boolean {
  if (rv.shape === 'circle') {
    return Math.hypot(x, z) <= Math.max(0, rv.radius - inset);
  }
  if (rv.shape === 'polygon' && rv.polygonPoints) {
    if (pointInPolygon(rv.polygonPoints, x, z)) {
      if (inset <= 0) return true;
      // Distance minimale aux côtés (segments), fiable aussi pour un L ou un U.
      return distanceToPolygonEdges(rv.polygonPoints, x, z) >= inset;
    }
    return false;
  }
  const b = getRoomBounds(rv);
  return x >= b.minX + inset && x <= b.maxX - inset && z >= b.minZ + inset && z <= b.maxZ - inset;
}

export function clampToRoom(rv: ResolvedVenue, x: number, z: number, inset = 0): [number, number] {
  if (rv.shape === 'circle') {
    const maxR = Math.max(0, rv.radius - inset);
    const d = Math.hypot(x, z);
    if (d <= maxR || d < 1e-6) return [x, z];
    const k = maxR / d;
    return [x * k, z * k];
  }
  if (rv.shape === 'polygon' && rv.polygonPoints) {
    if (isInsideRoom(rv, x, z, inset)) return [x, z];
    const pts = rv.polygonPoints;
    let bestX = x;
    let bestZ = z;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = Math.max(1e-9, dx * dx + dz * dz);
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
      const px = a.x + dx * t;
      const pz = a.z + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < bestD) {
        bestD = d;
        const len = Math.sqrt(len2);
        // décale légèrement vers l'intérieur de l'arête
        const inwardX = -dz / len;
        const inwardZ = dx / len;
        const push = Math.min(0.05, inset + 0.001);
        bestX = px + inwardX * push;
        bestZ = pz + inwardZ * push;
      }
    }
    if (isInsideRoom(rv, bestX, bestZ, inset)) return [bestX, bestZ];
    // Repli fiable pour les polygones non convexes : on échantillonne la
    // boîte englobante et on garde le point intérieur le plus proche du point
    // demandé (le centre moyen peut tomber dans le creux d'un U).
    const bx = getRoomBounds(rv);
    let nearX = 0;
    let nearZ = 0;
    let nearD = Infinity;
    const N = 24;
    for (let i = 0; i < N; i += 1) {
      for (let j = 0; j < N; j += 1) {
        const gx = bx.minX + ((i + 0.5) / N) * (bx.maxX - bx.minX);
        const gz = bx.minZ + ((j + 0.5) / N) * (bx.maxZ - bx.minZ);
        if (!isInsideRoom(rv, gx, gz, inset)) continue;
        const d = Math.hypot(gx - x, gz - z);
        if (d < nearD) {
          nearD = d;
          nearX = gx;
          nearZ = gz;
        }
      }
    }
    if (Number.isFinite(nearD)) return [nearX, nearZ];
    const c = polygonInteriorPoint(pts);
    return [c.x, c.z];
  }
  const b = getRoomBounds(rv);
  return [
    clamp(x, b.minX + inset, b.maxX - inset),
    clamp(z, b.minZ + inset, b.maxZ - inset),
  ];
}

/** Position monde du centre de la porte + direction sortante (vers l'extérieur). */
export function getDoorWorld(
  rv: ResolvedVenue,
  door: DoorSpec = rv.door
): { x: number; z: number; outward: [number, number] } {
  const dp = getDoorPlacement(rv, door);

  if (dp.isCircle) {
    const theta = dp.theta ?? 0;
    return {
      x: rv.radius * Math.sin(theta),
      z: -rv.radius * Math.cos(theta),
      outward: [Math.sin(theta), -Math.cos(theta)],
    };
  }

  const frame = getWallFrame(rv, dp.wall);
  return {
    x: frame.origin[0] + frame.tangent[0] * dp.center,
    z: frame.origin[1] + frame.tangent[1] * dp.center,
    outward: [-frame.inward[0], -frame.inward[1]],
  };
}

/**
 * Nettoie une VenueSpec : bornes, cohérence de forme, portes dans les murs.
 */
export function sanitizeVenue(input: VenueSpec): VenueSpec {
  const shape = input.shape;
  const inputArea = clamp(round(input.area, 2), LIMITS.areaMin, LIMITS.areaMax);
  let aspect = clamp(input.aspect > 0 ? input.aspect : 1.6, LIMITS.aspectMin, LIMITS.aspectMax);
  if (shape === 'square') aspect = 1;
  const wallHeight = clamp(round(input.wallHeight, 2), LIMITS.wallHeightMin, LIMITS.wallHeightMax);

  let area = inputArea;
  let polygonSides: number | undefined;
  let polygonPoints: PolygonPoint[] | undefined;
  let polygonTemplate = undefined as VenueSpec['polygonTemplate'];
  let validWalls: WallId[];
  let wallLen: (wall: WallId) => number;

  if (shape === 'polygon') {
    const sides = clampPolygonSides(input.polygonSides);
    if (input.polygonTemplate) {
      polygonTemplate = sanitizePolygonTemplate(input.polygonTemplate);
    }
    const rawPoints =
      input.polygonPoints ??
      (polygonTemplate && polygonTemplate.kind ? polygonTemplatePoints(polygonTemplate) : undefined);
    const resolved = resolvePolygonPoints(shape, sides, rawPoints, inputArea);
    polygonSides = resolved.sides;
    if (resolved.custom) {
      polygonPoints = resolved.points;
      area = clamp(round(polygonArea(resolved.points), 2), 0.1, LIMITS.areaMax * 4);
    } else {
      polygonPoints = undefined;
      area = inputArea;
    }
    const pts = resolved.points;
    const xs = pts.map((p) => p.x);
    const zs = pts.map((p) => p.z);
    const width = Math.max(0.2, Math.max(...xs) - Math.min(...xs));
    const depth = Math.max(0.2, Math.max(...zs) - Math.min(...zs));
    validWalls = pts.map((_, i) => edgeWallId(i));
    wallLen = (wall) => {
      const idx = edgeIndex(wall);
      if (idx >= 0 && idx < pts.length) {
        const a = pts[idx];
        const b = pts[(idx + 1) % pts.length];
        return Math.hypot(b.x - a.x, b.z - a.z);
      }
      return polygonPerimeter(pts);
    };
    void width;
    void depth;
  } else {
    const dims = computeDims(shape, area, aspect);
    validWalls = getWallIdsForShape(shape);
    wallLen = (wall) =>
      shape === 'circle'
        ? dims.perimeter
        : wall === 'n' || wall === 's'
          ? dims.width
          : dims.depth;
  }

  const raw = extractRawDoors(input);
  const doors = raw
    .slice(0, LIMITS.maxDoors)
    .map((d) => sanitizeOneDoor(d, shape, wallLen, validWalls));
  if (doors.length === 0) doors.push(sanitizeOneDoor(DEFAULT_DOOR, shape, wallLen, validWalls));

  const hiddenWalls = (Array.isArray(input.hiddenWalls) ? input.hiddenWalls : []).filter(
    (w, i, arr) => validWalls.includes(w) && arr.indexOf(w) === i
  );

  const draft: VenueSpec = {
    shape,
    area,
    aspect: round(aspect, 4),
    wallHeight,
    doors,
    floor: input.floor,
    walls: input.walls,
    hiddenWalls,
    ...(shape === 'polygon' && polygonSides !== undefined ? { polygonSides } : {}),
    ...(shape === 'polygon' && polygonPoints ? { polygonPoints } : {}),
    ...(shape === 'polygon' && polygonTemplate ? { polygonTemplate } : {})
  };

  const rv = resolveVenue(draft);
  draft.doors = draft.doors.map((door) => {
    const range = getDoorOffsetRange(rv, door);
    return { ...door, offset: round(clamp(door.offset, range.min, range.max), 4) };
  });

  return draft;
}
