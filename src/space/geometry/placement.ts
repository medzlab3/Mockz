import { ResolvedVenue, getCirclePoint, getDoorPlacement, getWallFrame, resolveVenue } from './room';
import { SpaceProject, VenueSpec } from '../types';

// ─────────────────────────────────────────────────────────────
//  Placement libre : dans l'enceinte ET en dehors
// ─────────────────────────────────────────────────────────────

/** Rayon d'extension autour de la pièce où l'on peut encore poser / glisser un élément. */
export const OUTSIDE_PLAY_MARGIN = 12;

/**
 * Bornage doux du placement : tout l'intérieur de la pièce reste accessible,
 * plus une couronne extérieure de `outside` mètres autour (pour poser des
 * éléments dehors : paillote, barrières, tapis, figurants, etc.).
 */
export function clampPlacement(
  rv: ResolvedVenue,
  x: number,
  z: number,
  outside = OUTSIDE_PLAY_MARGIN
): { x: number; z: number } {
  const halfW = (rv.shape === 'circle' ? rv.radius : rv.width / 2) + outside;
  const halfD = (rv.shape === 'circle' ? rv.radius : rv.depth / 2) + outside;
  return {
    x: Math.max(-halfW, Math.min(halfW, x)),
    z: Math.max(-halfD, Math.min(halfD, z))
  };
}

export interface EntrancePlacement {
  x: number;
  z: number;
  rotation: number;
  doorWidth: number;
}

/**
 * Position d'un tapis qui démarre au seuil de l'entrée principale et s'enfonce
 * de `length` mètres vers l'intérieur. `width` est la largeur du tapis.
 * Le tapis est aligné sur l'axe de la porte : rotation Y telle que son axe
 * local +Z (longueur) pointe vers l'intérieur de la pièce.
 */
export function entranceCarpetPlacement(
  venue: VenueSpec,
  length: number,
  width: number
): EntrancePlacement {
  const rv = resolveVenue(venue);
  const door = rv.door;
  const dp = getDoorPlacement(rv, door);
  const len = Math.max(0.3, length);
  const w = Math.max(0.4, width);

  if (rv.shape === 'circle') {
    const cp = getCirclePoint(rv, dp.center);
    const inward = cp.inward;
    const startX = cp.x + inward[0] * 0.04;
    const startZ = cp.z + inward[1] * 0.04;
    const rotation = Math.atan2(inward[0], inward[1]);
    return {
      x: round2(startX + inward[0] * (len / 2)),
      z: round2(startZ + inward[1] * (len / 2)),
      rotation,
      doorWidth: w
    };
  }

  const wall = dp.wall === 'circle' ? 's' : dp.wall;
  const frame = getWallFrame(rv, wall);
  const centerX = frame.origin[0] + frame.tangent[0] * dp.center;
  const centerZ = frame.origin[1] + frame.tangent[1] * dp.center;
  const inward = frame.inward;
  const rotation = Math.atan2(inward[0], inward[1]);
  return {
    x: round2(centerX + inward[0] * (len / 2 + 0.04)),
    z: round2(centerZ + inward[1] * (len / 2 + 0.04)),
    rotation,
    doorWidth: w
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Point de pose libre pour un nouvel élément : quelques positions types autour
 * du centre, décalées à chaque ajout, bornées à l'intérieur de l'enceinte.
 */
export function freeSpot(
  project: Pick<SpaceProject, 'venue' | 'furniture' | 'freePanels'>,
  width: number,
  depth: number
): { x: number; z: number } {
  const rv = resolveVenue(project.venue);
  const index = (project.furniture?.length ?? 0) + (project.freePanels?.length ?? 0);
  const patterns: Array<[number, number]> = [
    [0, 0],
    [1.6, 0],
    [-1.6, 0],
    [0, 1.6],
    [0, -1.6],
    [1.6, 1.6],
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6]
  ];
  const base = patterns[index % patterns.length];
  const extra = Math.floor(index / patterns.length) * 0.7;
  let x = base[0] + extra;
  let z = base[1] - extra;
  const margin = Math.max(0.3, Math.max(width, depth) / 2 + 0.1);
  if (rv.shape === 'circle') {
    const maxR = Math.max(0.3, rv.radius - margin);
    const d = Math.hypot(x, z);
    if (d > maxR) {
      x = (x / d) * maxR;
      z = (z / d) * maxR;
    }
  } else {
    const mx = Math.max(0.2, rv.width / 2 - margin);
    const mz = Math.max(0.2, rv.depth / 2 - margin);
    x = Math.max(-mx, Math.min(mx, x));
    z = Math.max(-mz, Math.min(mz, z));
  }
  return { x: round2(x), z: round2(z) };
}
