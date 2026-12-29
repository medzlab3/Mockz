import { AnnexSpace, SpaceProject } from '../space/types';
import { resolveVenue } from '../space/geometry/room';
import { getSceneBounds } from '../space/geometry/annexes';

// ─────────────────────────────────────────────────────────────
//  Miniatures du tableau de bord : format et cadrage.
//  Module pur (aucun Three.js, aucun DOM) pour rester testable.
// ─────────────────────────────────────────────────────────────

/** Format d'image des cartes (large, recadré en `cover` par la feuille de style). */
export const THUMB_WIDTH = 880;
export const THUMB_HEIGHT = 400;
export const THUMB_ASPECT = THUMB_WIDTH / THUMB_HEIGHT;
export const THUMB_FOV = 45;

/** Azimut et élévation de la vue trois-quarts (comme la vue Perspective). */
const AZIMUTH = (38 * Math.PI) / 180;
const ELEVATION = (40 * Math.PI) / 180;
/** Marge autour de la scène pour survivre au recadrage des cartes. */
const FRAME_MARGIN = 1.12;
const MIN_DISTANCE = 2.4;

export interface PreviewPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface PreviewBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/** Boîte englobante 3D de la scène : pièce, annexes et hauteur des murs. */
export function spacePreviewBounds(
  project: Pick<SpaceProject, 'venue' | 'annexes'>
): PreviewBounds {
  const base = resolveVenue(project.venue);
  const annexes: AnnexSpace[] = project.annexes ?? [];
  const b = getSceneBounds(project.venue, annexes);
  let top = base.wallHeight;
  for (const annex of annexes) top = Math.max(top, annex.wallHeight || 0);
  return { minX: b.minX, maxX: b.maxX, minY: 0, maxY: top, minZ: b.minZ, maxZ: b.maxZ };
}

/**
 * Pose trois-quarts qui cadre toute la scène dans le format large des cartes :
 * on projette les huit coins de la boîte englobante et on recule la caméra
 * juste assez pour qu'ils tiennent dans le champ, avec une petite marge.
 */
export function computeSpacePreviewPose(
  project: Pick<SpaceProject, 'venue' | 'annexes'>,
  aspect: number = THUMB_ASPECT,
  fovDeg: number = THUMB_FOV
): PreviewPose {
  const box = spacePreviewBounds(project);
  const target: [number, number, number] = [
    (box.minX + box.maxX) / 2,
    (box.maxY - box.minY) * 0.42,
    (box.minZ + box.maxZ) / 2
  ];

  // Direction du centre vers la caméra.
  const dir: [number, number, number] = [
    Math.sin(AZIMUTH) * Math.cos(ELEVATION),
    Math.sin(ELEVATION),
    Math.cos(AZIMUTH) * Math.cos(ELEVATION)
  ];
  // Repère caméra (forward = -dir, right et up orthonormés).
  const right: [number, number, number] = [dir[2], 0, -dir[0]];
  const rightLen = Math.hypot(right[0], right[2]) || 1;
  right[0] /= rightLen;
  right[2] /= rightLen;
  // up = cross(right, forward) = cross(right, -dir)
  const up: [number, number, number] = [
    right[1] * -dir[2] - right[2] * -dir[1],
    right[2] * -dir[0] - right[0] * -dir[2],
    right[0] * -dir[1] - right[1] * -dir[0]
  ];

  const tanV = Math.tan((fovDeg * Math.PI) / 360);
  const tanH = tanV * Math.max(0.2, aspect);
  let dist = MIN_DISTANCE;

  for (const x of [box.minX, box.maxX]) {
    for (const y of [box.minY, box.maxY]) {
      for (const z of [box.minZ, box.maxZ]) {
        const vx = x - target[0];
        const vy = y - target[1];
        const vz = z - target[2];
        const toward = vx * dir[0] + vy * dir[1] + vz * dir[2];
        const horiz = Math.abs(vx * right[0] + vy * right[1] + vz * right[2]);
        const vert = Math.abs(vx * up[0] + vy * up[1] + vz * up[2]);
        dist = Math.max(dist, horiz / tanH + toward, vert / tanV + toward);
      }
    }
  }
  dist *= FRAME_MARGIN;

  return {
    position: [
      target[0] + dir[0] * dist,
      target[1] + dir[1] * dist,
      target[2] + dir[2] * dist
    ],
    target
  };
}
