import { rotationForCalibration } from './planPdf';
import type { PlanBackground } from './types';

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const BG_FIT_RATIO = 0.94;
export const BG_MIN_SIZE = 0.5;
export const BG_MAX_SIZE = 200;
export const BG_OPACITY_DEFAULT = 0.55;

const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Place une image (largeur × hauteur en pixels) centrée dans la boîte donnée,
 * à la plus grande taille qui y tient sans déformation.
 */
export function fitBackgroundToBounds(
  imageWidthPx: number,
  imageHeightPx: number,
  bounds: Bounds2D,
  center?: { x: number; z: number }
): Pick<PlanBackground, 'x' | 'z' | 'width' | 'height'> {
  const aspect =
    imageWidthPx > 0 && imageHeightPx > 0 ? imageHeightPx / imageWidthPx : 0.75;
  const spanX = Math.max(0.5, bounds.maxX - bounds.minX);
  const spanZ = Math.max(0.5, bounds.maxZ - bounds.minZ);
  const width = Math.min(spanX * BG_FIT_RATIO, (spanZ * BG_FIT_RATIO) / aspect);
  const height = width * aspect;
  return {
    x: round2(center ? center.x : (bounds.minX + bounds.maxX) / 2),
    z: round2(center ? center.z : (bounds.minZ + bounds.maxZ) / 2),
    width: round2(Math.max(BG_MIN_SIZE, width)),
    height: round2(Math.max(BG_MIN_SIZE, height))
  };
}

/**
 * Calage par deux points : l'image est agrandie ou réduite pour que la
 * distance entre A et B (points cliqués dans le plan) corresponde à
 * `realMeters` mètres réels. Le point A reste fixe sous le pointeur.
 * Renvoie null si les points sont confondus ou la distance invalide.
 */
export function calibrateBackground(
  bg: PlanBackground,
  a: { x: number; z: number },
  b: { x: number; z: number },
  realMeters: number
): { bg: PlanBackground; ratio: number } | null {
  const measured = Math.hypot(b.x - a.x, b.z - a.z);
  if (measured < 0.05) return null;
  if (!Number.isFinite(realMeters) || realMeters < 0.1 || realMeters > BG_MAX_SIZE) return null;
  const ratio = clamp(realMeters / measured, 0.05, 20);
  const width = clamp(bg.width * ratio, BG_MIN_SIZE, BG_MAX_SIZE);
  const height = clamp(bg.height * ratio, BG_MIN_SIZE, BG_MAX_SIZE);
  return {
    ratio,
    bg: {
      ...bg,
      x: round2(a.x + (bg.x - a.x) * ratio),
      z: round2(a.z + (bg.z - a.z) * ratio),
      width: round2(width),
      height: round2(height)
    }
  };
}

/** Crée un fond de plan à partir d'une image importée. */
export function createPlanBackground(
  dataUrl: string,
  name: string,
  imageWidthPx: number,
  imageHeightPx: number,
  bounds: Bounds2D,
  center?: { x: number; z: number }
): PlanBackground {
  const fit = fitBackgroundToBounds(imageWidthPx, imageHeightPx, bounds, center);
  return {
    dataUrl,
    name,
    ...fit,
    rotation: 0,
    opacity: BG_OPACITY_DEFAULT,
    visible: true
  };
}

/**
 * Calage avec rotation automatique : le segment A→B cliqué est rendu
 * horizontal, puis l'image est mise à l'échelle de `realMeters`.
 */
export function calibrateBackgroundAligned(
  bg: PlanBackground,
  a: { x: number; z: number },
  b: { x: number; z: number },
  realMeters: number
): { bg: PlanBackground; ratio: number } | null {
  const delta = rotationForCalibration(a, b);
  const rot = bg.rotation + delta;
  const c = Math.cos(delta);
  const s = Math.sin(delta);
  const dx = bg.x - a.x;
  const dz = bg.z - a.z;
  const rotated = {
    ...bg,
    x: round2(a.x + dx * c - dz * s),
    z: round2(a.z + dx * s + dz * c),
    rotation: rot
  };
  return calibrateBackground(rotated, a, b, realMeters);
}
