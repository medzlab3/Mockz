// ─────────────────────────────────────────────────────────────
//  Flux de visite dans le Plan 2D : création et suppression
//  d'étapes, détection des traversées de mobilier.
// ─────────────────────────────────────────────────────────────

import type { Waypoint } from './types';

export interface FlowBox {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  label?: string;
}

/** Vrai si le segment [a,b] traverse le rectangle (Liang–Barsky). */
export function segmentCrossesBox(
  a: { x: number; z: number },
  b: { x: number; z: number },
  box: { x: number; z: number; width: number; depth: number }
): boolean {
  const minX = box.x - box.width / 2;
  const maxX = box.x + box.width / 2;
  const minZ = box.z - box.depth / 2;
  const maxZ = box.z + box.depth / 2;
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (clip(-dx, a.x - minX) && clip(dx, maxX - a.x) && clip(-dz, a.z - minZ) && clip(dz, maxZ - a.z)) {
    return true;
  }
  return false;
}

export interface FlowCrossing {
  /** Index de l'étape de départ (segment i → i+1). */
  stepIndex: number;
  boxId: string;
  label?: string;
}

/** Segments du flux qui traversent un meuble ou un panneau libre. */
export function flowCrossings(
  waypoints: Array<{ x: number; z: number }>,
  boxes: FlowBox[]
): FlowCrossing[] {
  const out: FlowCrossing[] = [];
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    for (const box of boxes) {
      if (segmentCrossesBox(a, b, box)) {
        out.push({ stepIndex: i, boxId: box.id, label: box.label });
      }
    }
  }
  return out;
}

export function makeFlowWaypoint(x: number, z: number, index: number, id: string): Waypoint {
  return {
    id,
    x: Math.round(x * 100) / 100,
    z: Math.round(z * 100) / 100,
    pauseMs: 2000,
    label: `Étape ${index + 1}`,
    target: { kind: 'auto' }
  };
}

/** Message lisible pour les traversées détectées. */
export function flowWarningMessage(crossings: FlowCrossing[]): string {
  if (crossings.length === 0) return '';
  const steps = Array.from(new Set(crossings.map((c) => c.stepIndex + 1)))
    .sort((a, b) => a - b)
    .join(', ');
  return `Le flux traverse du mobilier à l’étape ${steps}. Déplacez l’étape ou l’élément.`;
}
