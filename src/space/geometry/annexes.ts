import { AnnexSpace, DEFAULT_DOOR, DoorSpec, VenueSpec, WallId } from '../types';
import { getRoomBounds, resolveVenue, ResolvedVenue, RoomBounds } from './room';

function annexWallIds(annex: AnnexSpace): WallId[] {
  if (annex.shape === 'circle') return ['circle'];
  if (annex.shape === 'polygon') {
    const count = annex.polygonPoints?.length ?? annex.polygonSides ?? 6;
    return Array.from({ length: count }, (_, i) => `edge-${i}` as WallId);
  }
  return ['n', 'e', 's', 'w'];
}

/**
 * Entrées d’une annexe, uniformisées avec celles de la pièce principale.
 * Migre les anciennes portes simplifiées et garantit une entrée par défaut.
 */
export function getAnnexDoors(annex: AnnexSpace): DoorSpec[] {
  const validWalls = annexWallIds(annex);
  const fallbackWall: WallId =
    annex.shape === 'circle' ? 'circle' : annex.shape === 'polygon' ? 'edge-0' : 's';
  const defaultHeight = Math.max(
    0.4,
    Math.min(DEFAULT_DOOR.height, Math.max(0.4, annex.wallHeight - 0.1))
  );
  const raw = (annex.doors ?? []) as Array<Partial<DoorSpec>>;
  const mapped: DoorSpec[] = raw.map((d) => {
    const wall = validWalls.includes(d.wall as WallId) ? (d.wall as WallId) : fallbackWall;
    if (typeof d.design === 'string' && d.design) {
      return { ...DEFAULT_DOOR, ...(d as DoorSpec), wall };
    }
    return {
      ...DEFAULT_DOOR,
      wall,
      offset: d.offset ?? 0.5,
      width: d.width ?? 1.1,
      height: d.height ?? defaultHeight
    };
  });
  if (mapped.length > 0) return mapped;
  return [
    {
      ...DEFAULT_DOOR,
      wall: fallbackWall,
      offset: 0.5,
      width: 1.1,
      height: defaultHeight
    }
  ];
}

/** Résout les dimensions d’un espace annexe comme une pièce indépendante. */
export function resolveAnnex(annex: AnnexSpace): ResolvedVenue {
  const spec: VenueSpec = {
    shape: annex.shape,
    area: Math.max(1, annex.area),
    aspect: annex.aspect ?? 1,
    wallHeight: Math.max(0, annex.wallHeight),
    doors: getAnnexDoors(annex),
    floor: annex.floor ?? 'concrete',
    walls: annex.walls ?? 'white',
    hiddenWalls: [],
    ...(annex.polygonSides ? { polygonSides: annex.polygonSides } : {}),
    ...(annex.polygonPoints ? { polygonPoints: annex.polygonPoints } : {})
  };
  return resolveVenue(spec);
}

/** Boîte englobante d’un espace annexe dans les coordonnées du projet. */
export function getAnnexBounds(annex: AnnexSpace): RoomBounds {
  const b = getRoomBounds(resolveAnnex(annex));
  return {
    minX: b.minX + annex.x,
    maxX: b.maxX + annex.x,
    minZ: b.minZ + annex.z,
    maxZ: b.maxZ + annex.z,
    inradius: b.inradius
  };
}

/** Boîte englobante de toute la scène : pièce principale + espaces annexes. */
export function getSceneBounds(venue: VenueSpec, annexes: AnnexSpace[] = []): RoomBounds {
  const base = getRoomBounds(resolveVenue(venue));
  if (!annexes || annexes.length === 0) return base;
  let minX = base.minX;
  let maxX = base.maxX;
  let minZ = base.minZ;
  let maxZ = base.maxZ;
  for (const annex of annexes) {
    const b = getAnnexBounds(annex);
    minX = Math.min(minX, b.minX);
    maxX = Math.max(maxX, b.maxX);
    minZ = Math.min(minZ, b.minZ);
    maxZ = Math.max(maxZ, b.maxZ);
  }
  return { ...base, minX, maxX, minZ, maxZ };
}
