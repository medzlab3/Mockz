// Aimantation du placement 3D : grille de 25 cm, murs de l'enceinte et centre de l'espace.
import type { ResolvedVenue } from './geometry/room';

export const SNAP_GRID = 0.25;
export const SNAP_WALL_TOLERANCE = 0.14;
export const SNAP_CENTER_TOLERANCE = 0.1;

const round2 = (v: number) => Math.round(v * 100) / 100;

function snapAxis(value: number, halfExtent: number, size: number): number {
  // Bord de l'objet à moins de 14 cm du mur : on le plaque contre le mur.
  const leftEdge = value - size / 2;
  const rightEdge = value + size / 2;
  if (Math.abs(leftEdge + halfExtent) < SNAP_WALL_TOLERANCE) return -halfExtent + size / 2;
  if (Math.abs(rightEdge - halfExtent) < SNAP_WALL_TOLERANCE) return halfExtent - size / 2;
  // Axe de l'espace à moins de 10 cm : on centre.
  if (Math.abs(value) < SNAP_CENTER_TOLERANCE) return 0;
  return Math.round(value / SNAP_GRID) * SNAP_GRID;
}

/**
 * Renvoie la position aimantée d'un élément (centre x, z).
 * Désactivé, la position est renvoyée telle quelle.
 */
export function snapPlacement(
  rv: ResolvedVenue,
  x: number,
  z: number,
  width: number,
  depth: number,
  enabled = true
): { x: number; z: number } {
  if (!enabled) return { x, z };
  if (rv.shape === 'circle') {
    const half = Math.max(width, depth) / 2;
    // Accroche au bord intérieur du cercle : distance au mur < tolérance.
    const r = Math.hypot(x, z);
    if (r > 0.001 && Math.abs(rv.radius - (r + half)) < SNAP_WALL_TOLERANCE) {
      const k = Math.max(0.05, rv.radius - half) / r;
      return { x: round2(x * k), z: round2(z * k) };
    }
    const nx = Math.abs(x) < SNAP_CENTER_TOLERANCE ? 0 : Math.round(x / SNAP_GRID) * SNAP_GRID;
    const nz = Math.abs(z) < SNAP_CENTER_TOLERANCE ? 0 : Math.round(z / SNAP_GRID) * SNAP_GRID;
    return { x: round2(nx), z: round2(nz) };
  }
  const hw = rv.width / 2;
  const hd = rv.depth / 2;
  return {
    x: round2(snapAxis(x, hw, width)),
    z: round2(snapAxis(z, hd, depth))
  };
}

export interface SnapObstacle {
  id?: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export const SNAP_OBJECT_TOLERANCE = 0.12;

/**
 * Accroche aux bords des autres objets : alignement sur les bords ou le centre
 * (X/Z) et contact bord à bord, si l'écart est inférieur à la tolérance.
 * Renvoie aussi les axes du repère à afficher au sol (guideX / guideZ).
 */
export function snapToNeighbors(
  x: number,
  z: number,
  width: number,
  depth: number,
  others: SnapObstacle[],
  tolerance = SNAP_OBJECT_TOLERANCE
): { x: number; z: number; guideX: number | null; guideZ: number | null } {
  let nx = x;
  let nz = z;
  let guideX: number | null = null;
  let guideZ: number | null = null;
  let bestX = tolerance;
  let bestZ = tolerance;
  for (const o of others) {
    const xCandidates: Array<[number, number]> = [
      [o.x, Math.abs(x - o.x)], // centres alignés
      [o.x - o.width / 2 + width / 2, Math.abs(x - (o.x - o.width / 2 + width / 2))], // bord gauche
      [o.x + o.width / 2 - width / 2, Math.abs(x - (o.x + o.width / 2 - width / 2))], // bord droit
      [o.x - o.width / 2 - width / 2, Math.abs(x - (o.x - o.width / 2 - width / 2))], // contact gauche
      [o.x + o.width / 2 + width / 2, Math.abs(x - (o.x + o.width / 2 + width / 2))] // contact droit
    ];
    for (const [cand, dist] of xCandidates) {
      if (dist < bestX) {
        bestX = dist;
        nx = round2(cand);
        guideX = o.x;
      }
    }
    const zCandidates: Array<[number, number]> = [
      [o.z, Math.abs(z - o.z)],
      [o.z - o.depth / 2 + depth / 2, Math.abs(z - (o.z - o.depth / 2 + depth / 2))],
      [o.z + o.depth / 2 - depth / 2, Math.abs(z - (o.z + o.depth / 2 - depth / 2))],
      [o.z - o.depth / 2 - depth / 2, Math.abs(z - (o.z - o.depth / 2 - depth / 2))],
      [o.z + o.depth / 2 + depth / 2, Math.abs(z - (o.z + o.depth / 2 + depth / 2))]
    ];
    for (const [cand, dist] of zCandidates) {
      if (dist < bestZ) {
        bestZ = dist;
        nz = round2(cand);
        guideZ = o.z;
      }
    }
  }
  return { x: nx, z: nz, guideX, guideZ };
}

// Tolérance du repère de l'axe central : on n'affiche le guide que s'il vient d'un objet.
export function snapPlacementWithGuide(
  rv: ResolvedVenue,
  x: number,
  z: number,
  width: number,
  depth: number,
  enabled = true,
  others: SnapObstacle[] = []
): { x: number; z: number; guideX: number | null; guideZ: number | null } {
  const base = snapPlacement(rv, x, z, width, depth, enabled);
  if (!enabled || others.length === 0) return { ...base, guideX: null, guideZ: null };
  const near = snapToNeighbors(base.x, base.z, width, depth, others);
  return near;
}

/** Ramène un point (centre d'un élément) à l'intérieur de l'enceinte, avec sa taille. */
export function clampToVenue(
  rv: ResolvedVenue,
  x: number,
  z: number,
  width: number,
  depth: number
): { x: number; z: number } {
  if (rv.shape === 'circle') {
    const maxR = Math.max(0.05, rv.radius - Math.max(width, depth) / 2);
    const r = Math.hypot(x, z);
    if (r <= maxR || r < 0.001) return { x: round2(x), z: round2(z) };
    const k = maxR / r;
    return { x: round2(x * k), z: round2(z * k) };
  }
  const hw = Math.max(0.05, rv.width / 2 - width / 2);
  const hd = Math.max(0.05, rv.depth / 2 - depth / 2);
  return {
    x: round2(Math.max(-hw, Math.min(hw, x))),
    z: round2(Math.max(-hd, Math.min(hd, z)))
  };
}

/** Ne garde que les obstacles proches d'un point (rayon en mètres) : perf des glissés. */
export function nearbyObstacles<T extends SnapObstacle>(
  others: T[],
  x: number,
  z: number,
  radius = 3
): T[] {
  return others.filter((o) => Math.hypot(o.x - x, o.z - z) <= radius);
}
