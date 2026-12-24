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

/** Nombre d’ondulations / plis par défaut, et libellé du champ numérique associé. */
export const PANEL_SHAPE_DEFAULT_COUNT: Record<PanelShapeKind, number> = {
  flat: 0,
  zigzag: 4,
  curve: 1,
  wave: 1,
  fold: 1
};

export const PANEL_SHAPE_COUNT_LABELS: Record<PanelShapeKind, string> = {
  flat: 'Nombre',
  zigzag: 'Nombre de zigzags',
  curve: 'Nombre de courbes',
  wave: 'Nombre de vagues',
  fold: 'Nombre de plis'
};

export const PANEL_SHAPE_COUNT_MIN = 1;
export const PANEL_SHAPE_COUNT_MAX = 16;
export const PANEL_SHAPE_STRENGTH_MIN = 0;
export const PANEL_SHAPE_STRENGTH_MAX = 5;
export const PANEL_SHAPE_STRENGTH_DEFAULT = 1;

export function panelShapeCountFor(shape: PanelShapeKind | undefined, count?: number): number {
  const kind = shape ?? 'flat';
  const raw = typeof count === 'number' && Number.isFinite(count) ? count : PANEL_SHAPE_DEFAULT_COUNT[kind];
  return Math.max(PANEL_SHAPE_COUNT_MIN, Math.min(PANEL_SHAPE_COUNT_MAX, Math.round(raw)));
}

export function panelShapeStrengthFor(strength?: number): number {
  if (typeof strength !== 'number' || !Number.isFinite(strength)) {
    return PANEL_SHAPE_STRENGTH_DEFAULT;
  }
  return Math.max(PANEL_SHAPE_STRENGTH_MIN, Math.min(PANEL_SHAPE_STRENGTH_MAX, strength));
}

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
export function panelProfile(
  shape: PanelShapeKind | undefined,
  width: number,
  count?: number,
  strength?: number
): PanelProfilePoint[] {
  const w = Math.max(0.05, width);
  const kind: PanelShapeKind = shape ?? 'flat';
  const a = panelShapeAmplitude(w);
  const n = panelShapeCountFor(kind, count);
  const force = panelShapeStrengthFor(strength);
  const us: number[] = [];
  const zs: number[] = [];

  if (kind === 'zigzag') {
    // n zigzags accordéon : les extrémités restent au plan du joint.
    const zAmp = a * 0.85 * force;
    us.push(0);
    zs.push(0);
    for (let i = 0; i < n; i += 1) {
      us.push((2 * i + 1) / (2 * n));
      zs.push(i % 2 === 0 ? zAmp : -zAmp);
    }
    us.push(1);
    zs.push(0);
  } else if (kind === 'curve') {
    const samples = Math.max(12, n * 12);
    for (let i = 0; i <= samples; i += 1) {
      const u = i / samples;
      us.push(u);
      zs.push(a * 1.3 * force * Math.sin(Math.PI * n * u));
    }
  } else if (kind === 'wave') {
    const samples = Math.max(16, n * 16);
    for (let i = 0; i <= samples; i += 1) {
      const u = i / samples;
      us.push(u);
      zs.push(a * 0.9 * force * Math.sin(Math.PI * 2 * n * u));
    }
  } else if (kind === 'fold') {
    const zAmp = a * 1.4 * force;
    us.push(0);
    zs.push(0);
    for (let i = 0; i < n; i += 1) {
      us.push((i + 0.5) / n);
      zs.push(zAmp);
      us.push((i + 1) / n);
      zs.push(0);
    }
  } else {
    us.push(0, 1);
    zs.push(0, 0);
  }

  return us.map((u, i) => ({ u, x: -w / 2 + u * w, z: zs[i] }));
}

/** Débord maximal hors du plan (pour la boîte de sélection, etc.). */
export function panelProfileExtent(
  shape: PanelShapeKind | undefined,
  width: number,
  count?: number,
  strength?: number
): {
  minZ: number;
  maxZ: number;
} {
  const pts = panelProfile(shape, width, count, strength);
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
  u: number,
  count?: number,
  strength?: number
): PanelSurfaceSample {
  const w = Math.max(0.05, width);
  const kind: PanelShapeKind = shape ?? 'flat';
  const pts = panelProfile(kind, w, count, strength);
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
