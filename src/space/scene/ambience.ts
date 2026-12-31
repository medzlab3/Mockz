import { Ambience } from '../types';

// ─────────────────────────────────────────────────────────────
//  Ambiances lumineuses partagées : studio 3D, vue client,
//  exports et miniatures du tableau de bord.
// ─────────────────────────────────────────────────────────────

export interface AmbienceConfig {
  background: number;
  exposure: number;
  hemi: number;
  key: number;
  fill: number;
  env: number;
}

export const AMBIENCE: Record<Ambience, AmbienceConfig> = {
  studio: { background: 0x16120d, exposure: 1.0, hemi: 0.3, key: 2.05, fill: 0.5, env: 0.42 },
  gallery: { background: 0x0f0d0b, exposure: 0.92, hemi: 0.22, key: 1.45, fill: 0.38, env: 0.3 },
  night: { background: 0x050403, exposure: 0.8, hemi: 0.14, key: 0.9, fill: 0.22, env: 0.16 },
  day: { background: 0xbcd9f5, exposure: 1.08, hemi: 0.62, key: 2.3, fill: 0.46, env: 0.72 }
};

/** Champ de vision commun aux vues studio et aux miniatures. */
export const STUDIO_FOV = 45;

export function resolveAmbience(ambience: Ambience | undefined): AmbienceConfig {
  return AMBIENCE[ambience ?? 'studio'] ?? AMBIENCE.studio;
}
