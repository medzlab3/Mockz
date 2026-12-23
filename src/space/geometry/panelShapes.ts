import { PanelShapeKind } from '../types';

// ─────────────────────────────────────────────────────────────
//  Profils de panneaux — géométrie pure (aucun import Three.js)
//  Droits, zigzag accordéon, courbe, vague ou pliés.
//  Les extrémités restent toujours à z = 0 pour que les joints
//  (piliers, panneaux voisins) restent parfaitement alignés.
// ─────────────────────────────────────────────────────────────

export const PANEL_SHAPE_ORDER: PanelShapeKind[] = ['flat', 'zigzag', 'curve', 'wave', 'fold'];

export const PANEL_SHAPE_LABELS: Record<PanelShapeKind, string> = {
  flat: 'Droit',
  zigzag: 'Zigzag',
  curve: 'Courbe',
  wave: 'Vague',
  fold: 'Plié'
};

export interface PanelProfilePoint {
  /** Position horizontale locale le long de la largeur (m). */
  x: number;
  /** Déport hors du plan du panneau (m), + = face intérieure. */
  z: number;
  /** Paramètre 0..1 le long de la largeur (pour les UV). */
  u: number;
}

export interface PanelSurfaceSample {
  x: number;
  z: number;
  /** Rotation Y locale du segment (rad). */
  angle: number;
  /** Normale locale du segment dans le plan (x, z). */
  nx: number;
  nz: number;
}

/** Amplitude du relief, proportionnée à la largeur du panneau. */
export function panelShapeAmplitude(width: number): number {
  return Math.max(0.05, Math.min(0.24, width * 0.1));
}

/** Profil polygonal du panneau (points de gauche à droite, x ∈ [-w/2, +w/2]). */
export function panelProfile(shape: PanelShapeKind | undefined, width: number): PanelProfilePoint[] {
  const w = Math.max(0.05, width);
  const kind: PanelShapeKind = shape ?? 'flat';
  const a = panelShapeAmplitude(w);
  const us: number[] = [];
  const zs: number[] = [];

  if (kind === 'zigzag') {
    // 4 plis accordéon : les extrémités restent au plan du joint.
    const zAmp = a * 0.85;
    us.push(0, 0.125, 0.375, 0.625, 0.875, 1);
    zs.push(0, zAmp, -zAmp, zAmp, -zAmp, 0);
  } else if (kind === 'curve') {
    const n = 12;
    for (let i = 0; i <= n; i += 1) {
      const u = i / n;
      us.push(u);
      zs.push(a * 1.3 * Math.sin(Math.PI * u));
    }
  } else if (kind === 'wave') {
    const n = 16;
    for (let i = 0; i <= n; i += 1) {
      const u = i / n;
      us.push(u);
      zs.push(a * 0.9 * Math.sin(Math.PI * 2 * u));
    }
  } else if (kind === 'fold') {
    us.push(0, 0.5, 1);
    zs.push(0, a * 1.4, 0);
  } else {
    us.push(0, 1);
    zs.push(0, 0);
  }

  return us.map((u, i) => ({ u, x: -w / 2 + u * w, z: zs[i] }));
}

/** Débord maximal hors du plan (pour la boîte de sélection, etc.). */
export function panelProfileExtent(shape: PanelShapeKind | undefined, width: number): {
  minZ: number;
  maxZ: number;
} {
  const pts = panelProfile(shape, width);
  let minZ = 0;
  let maxZ = 0;
  for (const p of pts) {
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minZ, maxZ };
}

/** Point, angle et normale de la surface du panneau au paramètre u (0..1). */
export function panelSurfaceAt(
  shape: PanelShapeKind | undefined,
  width: number,
  u: number
): PanelSurfaceSample {
  const w = Math.max(0.05, width);
  const kind: PanelShapeKind = shape ?? 'flat';
  const pts = panelProfile(kind, w);
  const clampedU = Math.max(0, Math.min(1, u));

  // Trouve le segment contenant u
  let seg = pts.length - 2;
  for (let i = 0; i < pts.length - 1; i += 1) {
    if (clampedU <= pts[i + 1].u + 1e-9) {
      seg = i;
      break;
    }
  }
  const a = pts[Math.max(0, Math.min(pts.length - 2, seg))];
  const b = pts[seg + 1];
  const du = Math.max(1e-9, b.u - a.u);
  const t = Math.max(0, Math.min(1, (clampedU - a.u) / du));
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const angle = -Math.atan2(dz, dx);
  return {
    x: a.x + dx * t,
    z: a.z + dz * t,
    angle,
    nx: Math.sin(angle),
    nz: Math.cos(angle)
  };
}
