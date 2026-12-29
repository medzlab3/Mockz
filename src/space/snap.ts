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
