import {
  getDoorWorld,
  getWallFrame,
  ResolvedVenue
} from './room';

// ─────────────────────────────────────────────────────────────
//  Vues caméra : presets calculés depuis la géométrie de la pièce
// ─────────────────────────────────────────────────────────────

export type ViewKind = 'perspective' | 'entrance' | 'back' | 'top' | 'face';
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
  { kind: 'perspective', label: 'Perspective' }
];

const DEG = Math.PI / 180;

/** Rayon de la sphère englobant la pièce (depuis le centre, à mi-hauteur). */
export function getBoundingRadius(rv: ResolvedVenue): number {
  const halfH = rv.wallHeight / 2;
  if (rv.shape === 'circle') {
    return Math.sqrt(rv.radius * rv.radius + halfH * halfH);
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
  const dist = radius / Math.sin(half) * 1.08;
  return Math.max(2.2, dist);
}

export function getViewPreset(
  rv: ResolvedVenue,
  kind: ViewKind,
  aspect: number,
  fovDeg = 45
): CameraView {
  const aspectSafe = Math.max(0.2, aspect);

  if (kind === 'top') {
    const footprint =
      rv.shape === 'circle' ? rv.radius : Math.hypot(rv.width / 2, rv.depth / 2);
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
    const target: [number, number, number] = [0, Math.min(1.0, rv.wallHeight * 0.38), 0];
    const dist = fitDistance(rv, aspectSafe, fovDeg) * 0.9;
    const azimuth = 38 * DEG;
    const elevation = 23 * DEG;
    const cosEl = Math.cos(elevation);
    return {
      position: [
        target[0] + Math.sin(azimuth) * cosEl * dist,
        target[1] + Math.sin(elevation) * dist,
        target[2] + Math.cos(azimuth) * cosEl * dist
      ],
      target
    };
  }

  const door = getDoorWorld(rv, rv.door);

  if (kind === 'face') {
    // Élévation extérieure : toute la façade du mur d'entrée, sans coupe.
    const wall = rv.door.wall === 'circle' ? 'circle' : rv.door.wall;
    const halfV = (fovDeg * DEG) / 2;
    const halfH = Math.atan(Math.tan(halfV) * aspectSafe);
    let cx = 0;
    let cz = 0;
    let wallWidth = rv.radius * 2;
    let outward: [number, number] = [door.outward[0], door.outward[1]];
    if (rv.shape !== 'circle') {
      const frame = getWallFrame(rv, wall);
      cx = frame.center[0];
      cz = frame.center[1];
      wallWidth = frame.length;
      outward = [-frame.inward[0], -frame.inward[1]];
    }
    const back =
      Math.max((wallWidth / 2 + 0.8) / Math.tan(halfH), (rv.wallHeight / 2 + 0.5) / Math.tan(halfV)) *
        1.06 +
      0.4;
    const eyeY = Math.min(1.75, rv.wallHeight * 0.62);
    return {
      position: [cx + outward[0] * back, eyeY, cz + outward[1] * back],
      target: [cx, rv.wallHeight * 0.44, cz]
    };
  }

  if (kind === 'entrance') {
    // Caméra devant la porte, légèrement décalée pour ne pas être masquée par le battant.
    const back = Math.max(3.6, Math.min(7.2, Math.max(rv.width, rv.depth) * 0.9));
    const tangent: [number, number] = [-door.outward[1], door.outward[0]];
    const lateral = 0.9;
    return {
      position: [
        door.x + door.outward[0] * back + tangent[0] * lateral,
        1.65,
        door.z + door.outward[1] * back + tangent[1] * lateral
      ],
      target: [0, Math.min(1.45, rv.wallHeight * 0.55), 0]
    };
  }

  // kind === 'back' : vue de dos, depuis l'extérieur côté opposé à la porte.
  const across =
    rv.shape === 'circle'
      ? rv.radius * 2
      : dpWallIsDepth(rv)
        ? rv.depth
        : rv.width;
  const back = Math.max(3.2, Math.min(6, Math.max(rv.width, rv.depth) * 0.75));
  const dist = across / 2 + back;
  return {
    position: [-door.outward[0] * dist, 1.6, -door.outward[1] * dist],
    target: [0, Math.min(1.25, rv.wallHeight * 0.48), 0]
  };
}

function dpWallIsDepth(rv: ResolvedVenue): boolean {
  if (rv.shape === 'circle') return false;
  const wall = rv.door.wall === 'circle' ? 's' : rv.door.wall;
  return wall === 'n' || wall === 's';
}

export function getViewLabel(kind: StudioView): string {
  if (kind === 'free') return 'Vue libre';
  return VIEW_PRESETS.find((p) => p.kind === kind)?.label ?? 'Vue';
}
