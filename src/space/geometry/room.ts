import { DoorDesign, DoorSpec, SpaceShape, VenueSpec, WallId } from '../types';

// ─────────────────────────────────────────────────────────────
//  Géométrie pure de la pièce — aucune dépendance Three.js
// ─────────────────────────────────────────────────────────────

export interface ResolvedVenue {
  shape: SpaceShape;
  width: number;
  depth: number;
  radius: number;
  wallHeight: number;
  area: number;
  aspect: number;
  perimeter: number;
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

export function resolveVenue(v: VenueSpec): ResolvedVenue {
  const area = Math.max(0.1, v.area);
  const aspect = v.aspect > 0 ? v.aspect : 1;

  let width = 0;
  let depth = 0;
  let radius = 0;
  let perimeter = 0;

  if (v.shape === 'rect') {
    width = Math.sqrt(area * aspect);
    depth = Math.sqrt(area / aspect);
    perimeter = 2 * (width + depth);
  } else if (v.shape === 'square') {
    width = depth = Math.sqrt(area);
    perimeter = 4 * width;
  } else {
    radius = Math.sqrt(area / Math.PI);
    width = depth = radius * 2;
    perimeter = 2 * Math.PI * radius;
  }

  const wallHeight = clamp(v.wallHeight, 2, 6);
  const wall: WallId =
    v.shape === 'circle' ? 'circle' : v.door.wall === 'circle' ? 's' : v.door.wall;

  const door: DoorSpec = {
    wall,
    offset: clamp(v.door.offset, 0, 1),
    width: clamp(v.door.width, 0.5, 2.4),
    height: clamp(v.door.height, 1.6, wallHeight - 0.15),
    design: (['frame', 'portal', 'arch', 'tower', 'svg'] as DoorDesign[]).includes(v.door.design)
      ? v.door.design
      : 'frame',
    color: v.door.color || '#ffc300',
    sign: typeof v.door.sign === 'string' ? v.door.sign : '',
    svgAssetId: v.door.svgAssetId ?? null,
    svgHeight: clamp(v.door.svgHeight ?? 2.6, 1.6, 5)
  };

  const validWalls: WallId[] = v.shape === 'circle' ? ['circle'] : ['n', 'e', 's', 'w'];
  const hiddenWalls = (Array.isArray(v.hiddenWalls) ? v.hiddenWalls : []).filter(
    (w, i, arr) => validWalls.includes(w) && arr.indexOf(w) === i
  );

  return {
    shape: v.shape,
    width,
    depth,
    radius,
    wallHeight,
    area,
    aspect,
    perimeter,
    door,
    floor: v.floor,
    walls: v.walls,
    hiddenWalls
  };
}

export function getWallLength(rv: ResolvedVenue, wall: WallId): number {
  if (wall === 'circle') return rv.perimeter;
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
    const width = clamp(door.width, 0.4, Math.max(0.4, rv.perimeter * 0.6));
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

  const wall: WallId = door.wall === 'circle' ? 's' : door.wall;
  const frame = getWallFrame(rv, wall);
  const margin = 0.12;
  const minC = Math.min(frame.length / 2, door.width / 2 + margin);
  const maxC = Math.max(frame.length / 2, frame.length - door.width / 2 - margin);
  const center = clamp(clamp(door.offset, 0, 1) * frame.length, minC, maxC);

  return {
    wall,
    isCircle: false,
    center,
    start: center - door.width / 2,
    end: center + door.width / 2,
    width: door.width,
    height: door.height,
  };
}

/** Plage valide de l'offset (0..1) pour que la porte reste dans le mur. */
export function getDoorOffsetRange(rv: ResolvedVenue, door: DoorSpec): { min: number; max: number } {
  if (rv.shape === 'circle') return { min: 0, max: 1 };
  const wall: WallId = door.wall === 'circle' ? 's' : door.wall;
  const length = getWallLength(rv, wall);
  const margin = 0.12;
  const half = door.width / 2 + margin;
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

/**
 * Segments libres d'un mur (hors porte et hors décor d'entrée), en coordonnées
 * locales le long du mur. Utilisé pour poser les panneaux.
 */
export function getFreeSpans(
  rv: ResolvedVenue,
  wall: WallId,
  door: DoorSpec = rv.door,
  margin = 0.1
): Array<{ start: number; end: number }> {
  const length = getWallLength(rv, wall);
  const usableStart = Math.min(margin, length / 2);
  const usableEnd = Math.max(length - margin, length / 2);
  const spans: Array<{ start: number; end: number }> = [];
  const clearance = getDoorClearance(door.design);

  if (wall === 'circle') {
    if (rv.shape === 'circle') {
      const dp = getDoorPlacement(rv, door);
      const free = Math.max(0, length - dp.width - 2 * clearance - 2 * margin);
      if (free > 0.001) {
        // L'arc libre démarre après la porte et fait le tour ; il peut dépasser `length`
        // (coordonnées d'arc continues, à ramener modulo le périmètre par le consommateur).
        const start = dp.end + clearance + margin;
        spans.push({ start, end: start + free });
      }
      return spans;
    }
    return [{ start: usableStart, end: usableEnd }];
  }

  const isDoorWall = rv.shape !== 'circle' && ((door.wall === 'circle' ? 's' : door.wall) === wall);

  if (!isDoorWall) {
    if (usableEnd - usableStart > 0.001) spans.push({ start: usableStart, end: usableEnd });
    return spans;
  }

  const dp = getDoorPlacement(rv, door);
  const leftEnd = dp.start - clearance - margin;
  const rightStart = dp.end + clearance + margin;

  if (leftEnd - usableStart > 0.001) spans.push({ start: usableStart, end: leftEnd });
  if (usableEnd - rightStart > 0.001) spans.push({ start: rightStart, end: usableEnd });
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
  return {
    minX: -rv.width / 2,
    maxX: rv.width / 2,
    minZ: -rv.depth / 2,
    maxZ: rv.depth / 2,
    inradius: Math.min(rv.width, rv.depth) / 2,
  };
}

export function isInsideRoom(rv: ResolvedVenue, x: number, z: number, inset = 0): boolean {
  if (rv.shape === 'circle') {
    return Math.hypot(x, z) <= Math.max(0, rv.radius - inset);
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
 * Nettoie une VenueSpec : bornes, cohérence de forme, porte dans les murs.
 */
export function sanitizeVenue(input: VenueSpec): VenueSpec {
  const shape = input.shape;
  const area = clamp(round(input.area, 2), 4, 400);
  let aspect = clamp(input.aspect > 0 ? input.aspect : 1.6, 0.3, 3.5);
  if (shape === 'square') aspect = 1;
  const wallHeight = clamp(round(input.wallHeight, 2), 2, 6);

  let wall: WallId = input.door.wall;
  if (shape === 'circle') wall = 'circle';
  else if (wall === 'circle') wall = 's';

  const doorWidth = clamp(round(input.door.width, 2), 0.6, 2.2);
  const doorHeight = clamp(round(input.door.height, 2), 1.8, wallHeight - 0.2);
  const doorDesign: DoorDesign = (
    ['frame', 'portal', 'arch', 'tower', 'svg'] as DoorDesign[]
  ).includes(input.door.design)
    ? input.door.design
    : 'frame';
  const doorColor = /^#[0-9a-fA-F]{6}$/.test(input.door.color || '')
    ? input.door.color
    : '#ffc300';
  const doorSign =
    typeof input.door.sign === 'string' ? input.door.sign.slice(0, 42) : '';
  const doorSvgAssetId =
    typeof input.door.svgAssetId === 'string' && input.door.svgAssetId
      ? input.door.svgAssetId
      : null;
  const doorSvgHeight = clamp(round(input.door.svgHeight ?? 2.6, 2), 1.6, 5);

  const validWalls: WallId[] = shape === 'circle' ? ['circle'] : ['n', 'e', 's', 'w'];
  const hiddenWalls = (Array.isArray(input.hiddenWalls) ? input.hiddenWalls : []).filter(
    (w, i, arr) => validWalls.includes(w) && arr.indexOf(w) === i
  );

  const draft: VenueSpec = {
    ...input,
    shape,
    area,
    aspect: round(aspect, 4),
    wallHeight,
    hiddenWalls,
    door: {
      wall,
      offset: clamp(input.door.offset, 0, 1),
      width: doorWidth,
      height: doorHeight,
      design: doorDesign,
      color: doorColor,
      sign: doorSign,
      svgAssetId: doorSvgAssetId,
      svgHeight: doorSvgHeight
    }
  };

  const rv = resolveVenue(draft);
  const range = getDoorOffsetRange(rv, draft.door);
  draft.door.offset = round(clamp(draft.door.offset, range.min, range.max), 4);

  return draft;
}
