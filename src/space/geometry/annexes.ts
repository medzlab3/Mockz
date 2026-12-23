import { AnnexSpace, VenueSpec } from '../types';
import { getRoomBounds, resolveVenue, ResolvedVenue, RoomBounds } from './room';

/** Résout les dimensions d’un espace annexe comme une pièce indépendante. */
export function resolveAnnex(annex: AnnexSpace): ResolvedVenue {
  const spec: VenueSpec = {
    shape: annex.shape,
    area: Math.max(1, annex.area),
    aspect: annex.aspect ?? 1,
    wallHeight: Math.max(0, annex.wallHeight),
    doors: [],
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
