// Éclairage des éléments lumineux : intensité réglable et halo au sol.
import type { FurnitureKind } from './types';

export const LIGHT_KINDS: FurnitureKind[] = ['neon', 'streetLamp', 'logoProjector', 'projectionScreen', 'lamp'];
export const LIGHT_INTENSITY_MIN = 0;
export const LIGHT_INTENSITY_MAX = 2;
export const LIGHT_INTENSITY_DEFAULT = 1;

export function isLightKind(kind: FurnitureKind): boolean {
  return LIGHT_KINDS.includes(kind);
}

export function normalizeLightIntensity(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return LIGHT_INTENSITY_DEFAULT;
  return Math.round(Math.max(LIGHT_INTENSITY_MIN, Math.min(LIGHT_INTENSITY_MAX, n)) * 100) / 100;
}

export function lightHaloOpacity(value: unknown): number {
  return Math.min(0.5, 0.16 * normalizeLightIntensity(value));
}

export function lightPower(intensity: unknown): number {
  return 0.35 + normalizeLightIntensity(intensity) * 1.4;
}
