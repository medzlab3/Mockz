import { AnnexSpace, VenueSpec } from '../types';
import { getDoorWorld, getRoomBounds, getRoomCenter, resolveVenue, RoomBounds } from './room';
import { getAnnexBounds, resolveAnnex } from './annexes';

/** Espace ciblé (pièce principale ou annexe) pour le cadrage, la vue drone et l'immersion. */
export interface FocusSpace {
  id: string;
  bounds: RoomBounds;
  centerX: number;
  centerZ: number;
  halfX: number;
  halfZ: number;
  radius: number;
  wallHeight: number;
  door: { x: number; z: number; outward: [number, number]; inward: [number, number] };
  right: [number, number];
  extentAlong: number;
  extentRight: number;
}

export function resolveFocusSpace(
  venue: VenueSpec,
  annexes: AnnexSpace[] = [],
  spaceId?: string | null
): FocusSpace {
  const annex =
    spaceId && spaceId !== 'main'
      ? (annexes || []).find((a) => a.id === spaceId) ?? null
      : null;
  let bounds: RoomBounds;
  let wallHeight: number;
  let doorX: number;
  let doorZ: number;
  let outward: [number, number];
  let centerX: number;
  let centerZ: number;
  if (annex) {
    const arv = resolveAnnex(annex);
    bounds = getAnnexBounds(annex);
    wallHeight = Math.max(0.2, annex.wallHeight ?? 0.6);
    const localDoor = getDoorWorld(arv, arv.door);
    doorX = localDoor.x + annex.x;
    doorZ = localDoor.z + annex.z;
    outward = localDoor.outward;
    const localCenter = getRoomCenter(arv);
    centerX = localCenter.x + annex.x;
    centerZ = localCenter.z + annex.z;
  } else {
    const rv = resolveVenue(venue);
    bounds = getRoomBounds(rv);
    wallHeight = rv.wallHeight;
    const door = getDoorWorld(rv, rv.door);
    doorX = door.x;
    doorZ = door.z;
    outward = door.outward;
    const center = getRoomCenter(rv);
    centerX = center.x;
    centerZ = center.z;
  }
  const len = Math.hypot(outward[0], outward[1]) || 1;
  const out: [number, number] = [outward[0] / len, outward[1] / len];
  const inward: [number, number] = [-out[0], -out[1]];
  const right: [number, number] = [-inward[1], inward[0]];
  const halfX = Math.max(0.25, (bounds.maxX - bounds.minX) / 2);
  const halfZ = Math.max(0.25, (bounds.maxZ - bounds.minZ) / 2);
  return {
    id: annex ? annex.id : 'main',
    bounds,
    centerX,
    centerZ,
    halfX,
    halfZ,
    radius: Math.hypot(halfX, halfZ),
    wallHeight,
    door: { x: doorX, z: doorZ, outward: out, inward },
    right,
    extentAlong: Math.abs(inward[0]) * halfX + Math.abs(inward[1]) * halfZ,
    extentRight: Math.abs(right[0]) * halfX + Math.abs(right[1]) * halfZ
  };
}

export function focusSpaceSphere(space: FocusSpace): {
  target: [number, number, number];
  radius: number;
} {
  const targetY = Math.max(0.4, Math.min(space.wallHeight * 0.5, space.wallHeight * 0.45));
  return {
    target: [space.centerX, targetY, space.centerZ],
    radius: Math.max(
      0.5,
      Math.hypot(space.halfX, space.halfZ, Math.max(0.6, space.wallHeight) / 2)
    )
  };
}
