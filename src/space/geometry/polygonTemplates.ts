import { PolygonPoint, PolygonTemplateKind, PolygonTemplateSpec } from '../types';

// ─────────────────────────────────────────────────────────────
//  Modèles de pièces en polygone non convexe (L, U, T).
//  Objectif : construire une forme en L comme celle du client en
//  saisissant quatre dimensions, sans tirer les sommets à la main.
//  Convention : x vers la droite, z vers le bas (entrée au sud).
//  Le premier côté (edge-0) est toujours l'entrée, au bas de la jambe.
// ─────────────────────────────────────────────────────────────

export type PolygonTemplateField = 'entryWidth' | 'backWidth' | 'length' | 'backDepth';

export const POLYGON_TEMPLATE_ORDER: PolygonTemplateKind[] = ['l', 'u', 't'];

export const POLYGON_TEMPLATE_LABELS: Record<PolygonTemplateKind, string> = {
  l: 'En L',
  u: 'En U',
  t: 'En T'
};

export const POLYGON_TEMPLATE_HINTS: Record<PolygonTemplateKind, string> = {
  l: 'Deux rectangles : une jambe depuis l’entrée et une barre au dos qui repart sur le côté.',
  u: 'Deux jambes depuis l’entrée reliées par un fond : le creux reste ouvert côté entrée.',
  t: 'Une tige depuis l’entrée qui rejoint une barre large au dos.'
};

export const POLYGON_TEMPLATE_DEFAULTS: Record<PolygonTemplateKind, PolygonTemplateSpec> = {
  // L du client : 20 m largeur d'entrée, 40 m largeur du dos, 50 m de long, retour de 20 m.
  l: { kind: 'l', entryWidth: 20, backWidth: 40, length: 50, backDepth: 20, flip: false },
  u: { kind: 'u', entryWidth: 8, backWidth: 24, length: 40, backDepth: 12 },
  t: { kind: 't', entryWidth: 12, backWidth: 40, length: 45, backDepth: 14 }
};

export const POLYGON_TEMPLATE_FIELD_LABELS: Record<
  PolygonTemplateKind,
  Record<PolygonTemplateField, string>
> = {
  l: {
    entryWidth: 'Largeur de l’entrée',
    backWidth: 'Largeur du dos',
    length: 'Longueur totale',
    backDepth: 'Profondeur du retour'
  },
  u: {
    entryWidth: 'Largeur des jambes',
    backWidth: 'Largeur du fond',
    length: 'Longueur totale',
    backDepth: 'Profondeur du fond'
  },
  t: {
    entryWidth: 'Largeur de la tige',
    backWidth: 'Largeur de la barre',
    length: 'Longueur totale',
    backDepth: 'Profondeur de la barre'
  }
};

const round3 = (v: number) => Math.round(v * 1000) / 1000;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function defaultPolygonTemplate(kind: PolygonTemplateKind): PolygonTemplateSpec {
  return { ...POLYGON_TEMPLATE_DEFAULTS[kind] };
}

/** Borne les dimensions et garde une forme fermée et non dégénérée. */
export function sanitizePolygonTemplate(
  input: Partial<PolygonTemplateSpec> | undefined | null
): PolygonTemplateSpec {
  const kind: PolygonTemplateKind =
    input?.kind === 'u' || input?.kind === 't' || input?.kind === 'l' ? input.kind : 'l';
  const def = POLYGON_TEMPLATE_DEFAULTS[kind];
  const num = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  let entryWidth = clamp(num(input?.entryWidth, def.entryWidth), 0.5, 120);
  const backWidth = clamp(num(input?.backWidth, def.backWidth), 1, 120);
  const length = clamp(num(input?.length, def.length), 1, 200);
  let backDepth = clamp(num(input?.backDepth, def.backDepth), 0.3, 200);

  // La barre et le retour doivent laisser une partie de jambe/tige.
  backDepth = Math.min(backDepth, Math.max(0.3, length - 0.5));

  if (kind === 'u') {
    // Deux jambes + creux : la largeur des jambes doit laisser un creux central.
    entryWidth = Math.min(entryWidth, Math.max(0.5, (backWidth - 0.5) / 2));
  } else {
    // La largeur d'entrée reste strictement plus petite que la largeur du dos.
    entryWidth = Math.min(entryWidth, Math.max(0.5, backWidth - 0.5));
  }

  return {
    kind,
    entryWidth: round3(entryWidth),
    backWidth: round3(backWidth),
    length: round3(length),
    backDepth: round3(backDepth),
    ...(kind === 'l' ? { flip: !!input?.flip } : {})
  };
}

/**
 * Sommets du polygone (coordonnées locales, le premier côté edge-0 est
 * l'entrée au bas de la jambe, parcours horaire à aire positive).
 */
export function polygonTemplatePoints(template: PolygonTemplateSpec): PolygonPoint[] {
  const t = sanitizePolygonTemplate(template);
  const { entryWidth: ew, backWidth: bw, length: len, backDepth: bd } = t;
  const p = (x: number, z: number): PolygonPoint => ({ x: round3(x), z: round3(z) });

  if (t.kind === 'u') {
    // Jambe gauche (entrée), fond, jambe droite, creux ouvert côté entrée.
    return [
      p(ew, len),
      p(0, len),
      p(0, 0),
      p(bw, 0),
      p(bw, len),
      p(bw - ew, len),
      p(bw - ew, bd),
      p(ew, bd)
    ];
  }

  if (t.kind === 't') {
    const xl = (bw - ew) / 2;
    const xr = (bw + ew) / 2;
    return [
      p(xr, len),
      p(xl, len),
      p(xl, bd),
      p(0, bd),
      p(0, 0),
      p(bw, 0),
      p(bw, bd),
      p(xr, bd)
    ];
  }

  // L : jambe à gauche avec retour à droite (image client) ou miroir.
  if (t.flip) {
    return [
      p(bw, len),
      p(bw - ew, len),
      p(bw - ew, bd),
      p(0, bd),
      p(0, 0),
      p(bw, 0)
    ];
  }
  return [p(ew, len), p(0, len), p(0, 0), p(bw, 0), p(bw, bd), p(ew, bd)];
}

/** Longueur du côté d'entrée (edge-0) pour un modèle. */
export function polygonTemplateEntryWidth(template: PolygonTemplateSpec): number {
  return sanitizePolygonTemplate(template).entryWidth;
}
