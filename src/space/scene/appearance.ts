// ─────────────────────────────────────────────────────────────
//  Pose des objets ajoutés : petite animation d'apparition
//  (l'objet se pose depuis le haut et reprend sa taille).
//  Module pur pour rester testable hors WebGL.
// ─────────────────────────────────────────────────────────────

/** Durée d'une pose, en millisecondes. */
export const APPEAR_DURATION = 340;
/** Décalage entre deux objets ajoutés d'un même geste. */
export const APPEAR_STAGGER = 45;
/** Décalage maximal, pour qu'une longue série reste réactive. */
export const APPEAR_MAX_DELAY = 180;
/** Hauteur de départ au-dessus de la position finale (m). */
export const APPEAR_LIFT = 0.34;
/** Échelle de départ (l'objet grandit jusqu'à 1 avec un léger dépassement). */
export const APPEAR_START_SCALE = 0.78;

export interface AppearancePose {
  scale: number;
  /** Décalage vertical au-dessus de la position finale (m). */
  lift: number;
  /** Vrai quand l'animation est terminée (repos exact). */
  done: boolean;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.20158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** État de la pose d'un objet à `elapsedMs` (index = rang dans le lot ajouté). */
export function appearancePose(elapsedMs: number, index = 0): AppearancePose {
  const delay = Math.min(APPEAR_MAX_DELAY, Math.max(0, index) * APPEAR_STAGGER);
  const t = (elapsedMs - delay) / APPEAR_DURATION;
  if (t <= 0) return { scale: 0.02, lift: APPEAR_LIFT, done: false };
  if (t >= 1) return { scale: 1, lift: 0, done: true };
  const pop = easeOutBack(t);
  const scale = APPEAR_START_SCALE + (1 - APPEAR_START_SCALE) * pop;
  return {
    scale: Math.max(0.02, scale),
    lift: APPEAR_LIFT * (1 - easeOutCubic(t)),
    done: false
  };
}
