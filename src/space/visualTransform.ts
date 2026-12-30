import type { PanelVisual } from './types';

export type VisualFit = PanelVisual['fit'];

export const VISUAL_SCALE_MIN = 0.5;
export const VISUAL_SCALE_MAX = 3;
export const VISUAL_OFFSET_LIMIT = 50; // en pourcentage de la face (±50 %)
export const VISUAL_ROTATION_MIN = -180;
export const VISUAL_ROTATION_MAX = 180;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const finite = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export interface VisualFrame {
  fit: VisualFit;
  scale: number;
  /** Décalage horizontal en fraction de la face (−0,5 = un demi-pan vers la gauche). */
  offsetX: number;
  /** Décalage vertical en fraction de la face. */
  offsetY: number;
  /** Rotation en radians. */
  rotation: number;
}

/** Borne et complète le cadrage d'un visuel (valeurs par défaut : pleine face, centré). */
export function sanitizeVisualFrame(v: Partial<PanelVisual> | null | undefined): VisualFrame {
  const fit: VisualFit =
    v?.fit === 'cover' || v?.fit === 'fill' || v?.fit === 'contain' ? v.fit : 'contain';
  return {
    fit,
    scale: clamp(finite(v?.scale, 1), VISUAL_SCALE_MIN, VISUAL_SCALE_MAX),
    offsetX: clamp(finite(v?.offsetX, 0), -VISUAL_OFFSET_LIMIT / 100, VISUAL_OFFSET_LIMIT / 100),
    offsetY: clamp(finite(v?.offsetY, 0), -VISUAL_OFFSET_LIMIT / 100, VISUAL_OFFSET_LIMIT / 100),
    rotation: clamp(
      finite(v?.rotation, 0),
      (VISUAL_ROTATION_MIN * Math.PI) / 180,
      (VISUAL_ROTATION_MAX * Math.PI) / 180
    )
  };
}

/**
 * Rectangle de dessin du visuel dans le canevas de la face (haut-gauche, taille),
 * avant application de la rotation autour du centre.
 */
export function computeVisualDraw(
  cw: number,
  ch: number,
  imgW: number,
  imgH: number,
  frame: Partial<VisualFrame>
): { x: number; y: number; w: number; h: number } {
  const f = sanitizeVisualFrame(frame as Partial<PanelVisual>);
  const iw = Math.max(1, imgW);
  const ih = Math.max(1, imgH);
  const iar = iw / ih;
  const car = cw / Math.max(1, ch);
  let dw: number;
  let dh: number;
  if (f.fit === 'fill') {
    dw = cw;
    dh = ch;
  } else if (f.fit === 'cover') {
    if (iar > car) {
      dh = ch;
      dw = dh * iar;
    } else {
      dw = cw;
      dh = dw / iar;
    }
  } else if (iar > car) {
    dw = cw;
    dh = dw / iar;
  } else {
    dh = ch;
    dw = dh * iar;
  }
  dw *= f.scale;
  dh *= f.scale;
  return {
    x: (cw - dw) / 2 + f.offsetX * cw,
    y: (ch - dh) / 2 + f.offsetY * ch,
    w: dw,
    h: dh
  };
}

/** Signature du cadrage, pour les clés de cache de textures. */
export function visualFrameKey(v: Partial<PanelVisual> | null | undefined): string {
  const f = sanitizeVisualFrame(v);
  return `${f.fit}|${f.scale.toFixed(2)}|${f.offsetX.toFixed(2)}|${f.offsetY.toFixed(2)}|${f.rotation.toFixed(3)}`;
}

/** Le visuel a-t-il été retouché (cadrage, zoom, rotation, ajustement) ? */
export function hasVisualEdits(v: Partial<PanelVisual> | null | undefined): boolean {
  const f = sanitizeVisualFrame(v);
  return (
    f.fit !== 'contain' ||
    Math.abs(f.scale - 1) > 0.001 ||
    Math.abs(f.offsetX) > 0.001 ||
    Math.abs(f.offsetY) > 0.001 ||
    Math.abs(f.rotation) > 0.001
  );
}

/** Réglage « fond perdu » : couvre la face et déborde de 12 %. */
export function bleedFrame(v: Partial<PanelVisual>): Partial<PanelVisual> {
  return { ...v, fit: 'cover', scale: 1.12 };
}

/** Copie le cadrage d'un visuel vers une autre face (mêmes réglages, même visuel ou non). */
export function copyVisualFraming(
  from: Partial<PanelVisual> | null | undefined,
  target?: Partial<PanelVisual> | null
): Partial<PanelVisual> {
  const f = sanitizeVisualFrame(from);
  return {
    ...(target ?? {}),
    fit: f.fit,
    scale: f.scale,
    offsetX: f.offsetX,
    offsetY: f.offsetY,
    rotation: f.rotation
  };
}

export const CUSTOM_BLEED_MIN = 0;
export const CUSTOM_BLEED_MAX = 15;

/** Borne un fond perdu libre exprimé en pourcentage (0 à 15 %). */
export function normalizeCustomBleed(percent: unknown): number {
  const n = typeof percent === 'number' ? percent : Number(percent);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(CUSTOM_BLEED_MIN, Math.min(CUSTOM_BLEED_MAX, n)) * 10) / 10;
}

/** Réglage « fond perdu » avec une valeur libre de 0 à 15 % (couvre la face et déborde). */
export function customBleedFrame(v: Partial<PanelVisual>, percent: number): Partial<PanelVisual> {
  const bleed = normalizeCustomBleed(percent);
  return { ...v, fit: 'cover', scale: Math.round((1 + bleed / 100) * 100) / 100 };
}
