import { getDoorWorld, getVenueWallIds, getWallFrame, ResolvedVenue } from './room';
import { createResolvedDronePlan, getDronePoseAt } from './drone';
import { WallId } from '../types';

// ─────────────────────────────────────────────────────────────
//  Vues caméra : presets calculés depuis la géométrie de la pièce.
//  Les murs restent toujours opaques : on entre dans la pièce avec
//  la caméra (zoom) au lieu d'un mode transparence automatique.
// ─────────────────────────────────────────────────────────────

export type ViewKind = 'perspective' | 'entrance' | 'back' | 'top' | 'face' | 'drone' | 'immersion';
export type StudioView = ViewKind | 'free';

export interface CameraView {
  position: [number, number, number];
  target: [number, number, number];
}

export const VIEW_PRESETS: Array<{ kind: ViewKind; label: string }> = [
  { kind: 'top', label: 'Haut' },
  { kind: 'face', label: 'Face' },
  { kind: 'entrance', label: 'Entrée' },
  { kind: 'back', label: 'Dos' },
  { kind: 'perspective', label: 'Perspective' },
  { kind: 'drone', label: 'Drone' },
  { kind: 'immersion', label: 'Immersion' }
];

const DEG = Math.PI / 180;

/** Rayon de la sphère englobant la pièce (depuis le centre, à mi-hauteur). */
export function getBoundingRadius(rv: ResolvedVenue): number {
  const halfH = rv.wallHeight / 2;
  if (rv.shape === 'circle') {
    return Math.sqrt(rv.radius * rv.radius + halfH * halfH);
  }
  if (rv.shape === 'polygon' && rv.polygonPoints) {
    let maxR = 0;
    for (const p of rv.polygonPoints) maxR = Math.max(maxR, Math.hypot(p.x, p.z));
    return Math.sqrt(maxR * maxR + halfH * halfH);
  }
  return Math.sqrt(
    (rv.width / 2) * (rv.width / 2) +
      (rv.depth / 2) * (rv.depth / 2) +
      halfH * halfH
  );
}

/** Distance caméra nécessaire pour cadrer toute la pièce selon l'aspect du canvas. */
export function fitDistance(rv: ResolvedVenue, aspect: number, fovDeg = 45): number {
  const safeAspect = Math.max(0.2, aspect);
  const halfV = (fovDeg * DEG) / 2;
  const halfH = Math.atan(Math.tan(halfV) * safeAspect);
  const half = Math.min(halfV, halfH);
  const radius = getBoundingRadius(rv);
  const dist = (radius / Math.sin(half)) * 1.08;
  return Math.max(2.2, dist);
}

function elevationView(
  rv: ResolvedVenue,
  cx: number,
  cz: number,
  wallWidth: number,
  outward: [number, number],
  aspect: number,
  fovDeg: number
): CameraView {
  const halfV = (fovDeg * DEG) / 2;
  const halfH = Math.atan(Math.tan(halfV) * Math.max(0.2, aspect));
  const back =
    Math.max(
      (wallWidth / 2 + 0.85) / Math.tan(halfH),
      (rv.wallHeight / 2 + 0.95) / Math.tan(halfV)
    ) *
      1.05 +
    0.35;
  const eyeY = Math.min(1.75, Math.max(0.2, rv.wallHeight * 0.62));
  return {
    position: [cx + outward[0] * back, eyeY, cz + outward[1] * back],
    target: [cx, Math.max(0.05, rv.wallHeight * 0.45), cz]
  };
}

export function getViewPreset(
  rv: ResolvedVenue,
  kind: ViewKind,
  aspect: number,
  fovDeg = 45
): CameraView {
  const aspectSafe = Math.max(0.2, aspect);

  if (kind === 'drone') {
    const plan = createResolvedDronePlan(rv);
    const pose = getDronePoseAt(plan, 0);
    return { position: pose.position, target: pose.target };
  }

  if (kind === 'top') {
    const footprint =
      rv.shape === 'circle'
        ? rv.radius
        : rv.shape === 'polygon' && rv.polygonPoints
          ? Math.max(0.1, ...rv.polygonPoints.map((p) => Math.hypot(p.x, p.z)))
          : Math.hypot(rv.width / 2, rv.depth / 2);
    const halfV = (fovDeg * DEG) / 2;
    const halfH = Math.atan(Math.tan(halfV) * aspectSafe);
    const half = Math.min(halfV, halfH);
    const dist = Math.max(2.6, (footprint / Math.sin(half)) * 1.12);
    return {
      position: [0, dist, Math.max(0.02, dist * 0.002)],
      target: [0, 0, 0]
    };
  }

  if (kind === 'perspective') {
    const target: [number, number, number] = [0, rv.wallHeight * 0.4, 0];
    const dist = fitDistance(rv, aspectSafe, fovDeg) * 1.02;
    const azimuth = 38 * DEG;
    // Élévation franche pour voir l'intérieur par-dessus les murs (qui restent opaques)
    const elevation = 40 * DEG;
    const cosEl = Math.cos(elevation);
    let y = target[1] + Math.sin(elevation) * dist;
    y = Math.max(y, rv.wallHeight + 0.6);
    return {
      position: [
        target[0] + Math.sin(azimuth) * cosEl * dist,
        y,
        target[2] + Math.cos(azimuth) * cosEl * dist
      ],
      target
    };
  }

  const door = getDoorWorld(rv, rv.door);

  if (kind === 'immersion') {
    const inward: [number, number] = [-door.outward[0], -door.outward[1]];
    const h = Math.max(0.9, Math.min(1.9, rv.wallHeight - 0.25));
    const d = Math.max(1.2, Math.min(rv.width, rv.depth) * 0.35);
    return {
      position: [door.x + inward[0] * 1.1, h, door.z + inward[1] * 1.1],
      target: [door.x + inward[0] * (1.1 + d), Math.min(1.05, h * 0.55), door.z + inward[1] * (1.1 + d)]
    };
  }

  if (kind === 'face') {
    // Élévation extérieure : toute la façade du mur d'entrée.
    const wall = rv.door.wall === 'circle' ? 'circle' : rv.door.wall;
    if (rv.shape === 'circle') {
      return elevationView(
        rv,
        0,
        0,
        rv.radius * 2,
        [door.outward[0], door.outward[1]],
        aspectSafe,
        fovDeg
      );
    }
    const frame = getWallFrame(rv, wall);
    return elevationView(
      rv,
      frame.center[0],
      frame.center[1],
      frame.length,
      [-frame.inward[0], -frame.inward[1]],
      aspectSafe,
      fovDeg
    );
  }

  if (kind === 'entrance') {
    // POV : on est déjà entré, juste derrière la porte, face à la pièce.
    const inradius =
      rv.shape === 'circle'
        ? rv.radius
        : rv.shape === 'polygon' && rv.polygonPoints
          ? Math.max(
              0.2,
              Math.min(...rv.polygonPoints.map((p) => Math.hypot(p.x, p.z))) * Math.cos(Math.PI / Math.max(3, rv.polygonPoints.length))
            )
          : Math.min(rv.width, rv.depth) / 2;
    const inDist = Math.min(1.35, Math.max(0.35, inradius * 0.5));
    // Œil humain (1,62 m), abaissé automatiquement pour les murs très bas
    const eyeY = Math.min(1.62, Math.max(0.2, rv.wallHeight * 0.82));
    return {
      position: [
        door.x - door.outward[0] * inDist,
        eyeY,
        door.z - door.outward[1] * inDist
      ],
      target: [0, Math.max(0.1, Math.min(1.25, rv.wallHeight * 0.48)), 0]
    };
  }

  // kind === 'back' : élévation extérieure côté opposé à la porte.
  if (rv.shape === 'circle') {
    return elevationView(
      rv,
      0,
      0,
      rv.radius * 2,
      [-door.outward[0], -door.outward[1]],
      aspectSafe,
      fovDeg
    );
  }
  const doorWall = rv.door.wall === 'circle' ? 's' : rv.door.wall;
  let opposite: WallId;
  if (rv.shape === 'polygon') {
    // Côté le plus éloigné du mur d'entrée (polygones réguliers ou personnalisés)
    const doorFrame = getWallFrame(rv, doorWall);
    let bestWall: WallId = doorWall;
    let bestDist = -1;
    for (const wall of getVenueWallIds(rv)) {
      if (wall === doorWall) continue;
      const f = getWallFrame(rv, wall);
      const dist = Math.hypot(f.center[0] - doorFrame.center[0], f.center[1] - doorFrame.center[1]);
      if (dist > bestDist) {
        bestDist = dist;
        bestWall = wall;
      }
    }
    opposite = bestWall;
  } else {
    opposite =
      doorWall === 'n' ? 's' : doorWall === 's' ? 'n' : doorWall === 'e' ? 'w' : 'e';
  }
  const frame = getWallFrame(rv, opposite);
  return elevationView(
    rv,
    frame.center[0],
    frame.center[1],
    frame.length,
    [-frame.inward[0], -frame.inward[1]],
    aspectSafe,
    fovDeg
  );
}

export function getViewLabel(kind: StudioView): string {
  if (kind === 'free') return 'Vue libre';
  return VIEW_PRESETS.find((p) => p.kind === kind)?.label ?? 'Vue';
}
