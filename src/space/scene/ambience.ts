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
  /** Couleurs de lumières (facultatives, valeurs studio par défaut). */
  hemiSky?: number;
  hemiGround?: number;
  keyColor?: number;
  fillColor?: number;
}

export const AMBIENCE: Record<Ambience, AmbienceConfig> = {
  studio: {
    background: 0x16120d, exposure: 1.0, hemi: 0.3, key: 2.05, fill: 0.5, env: 0.42,
    hemiSky: 0xfff6e8, hemiGround: 0x6b5a44, keyColor: 0xfff1dc, fillColor: 0xdfe8ff
  },
  gallery: {
    background: 0x0f0d0b, exposure: 0.92, hemi: 0.22, key: 1.45, fill: 0.38, env: 0.3,
    hemiSky: 0xfff6e8, hemiGround: 0x6b5a44, keyColor: 0xfff1dc, fillColor: 0xdfe8ff
  },
  night: {
    background: 0x0a1324, exposure: 1.0, hemi: 0.34, key: 1.18, fill: 0.28, env: 0.4,
    hemiSky: 0x3b5582, hemiGround: 0x121a28, keyColor: 0xbcd2ff, fillColor: 0x5f80b3
  },
  day: {
    background: 0xbcd9f5, exposure: 1.08, hemi: 0.62, key: 2.3, fill: 0.46, env: 0.76,
    hemiSky: 0xdfeeff, hemiGround: 0xb7ad9b, keyColor: 0xfff3dd, fillColor: 0xbcd7f6
  }
};

/** Champ de vision commun aux vues studio et aux miniatures. */
export const STUDIO_FOV = 45;

export function resolveAmbience(ambience: Ambience | undefined): AmbienceConfig {
  return AMBIENCE[ambience ?? 'studio'] ?? AMBIENCE.studio;
}
