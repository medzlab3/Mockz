// ─────────────────────────────────────────────────────────────
//  Qualité de rendu : mode standard ou mode économie
//  (résolution adaptée, ombres simplifiées).
// ─────────────────────────────────────────────────────────────

export type QualityMode = 'standard' | 'eco';

export const QUALITY_KEY = 'mockz-space-quality';

export interface QualitySettings {
  mode: QualityMode;
  /** Plafond de pixel ratio appliqué au moteur 3D. */
  pixelRatioCap: number;
  /** Type d'ombres : douces (PCFSoft) ou basiques. */
  shadowType: 'soft' | 'basic';
  label: string;
}

export function normalizeQuality(raw: unknown): QualityMode {
  return raw === 'eco' ? 'eco' : 'standard';
}

export function qualitySettings(mode: QualityMode): QualitySettings {
  if (mode === 'eco') {
    return { mode: 'eco', pixelRatioCap: 1, shadowType: 'basic', label: 'Éco' };
  }
  return { mode: 'standard', pixelRatioCap: 2, shadowType: 'soft', label: 'Standard' };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function readQuality(storage?: StorageLike | null): QualityMode {
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return normalizeQuality(st?.getItem(QUALITY_KEY));
  } catch {
    return 'standard';
  }
}

export function saveQuality(mode: QualityMode, storage?: StorageLike | null): void {
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    st?.setItem(QUALITY_KEY, normalizeQuality(mode));
  } catch {
    /* ignore */
  }
}
