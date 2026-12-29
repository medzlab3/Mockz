// ─────────────────────────────────────────────────────────────
//  Cotes entre éléments sur le plan 2D : distance entre deux
//  éléments sélectionnés, écart, diagonale et choix de l'unité.
// ─────────────────────────────────────────────────────────────

export type DimUnit = 'm' | 'cm' | 'ft';

export const DIM_UNITS: Array<{ id: DimUnit; label: string }> = [
  { id: 'm', label: 'Mètres' },
  { id: 'cm', label: 'Centimètres' },
  { id: 'ft', label: 'Pieds' }
];

export const DIM_UNIT_KEY = 'mockz-plan-dim-unit';

export function normalizeDimUnit(raw: unknown): DimUnit {
  return raw === 'cm' || raw === 'ft' ? raw : 'm';
}

export function readDimUnit(): DimUnit {
  try {
    return normalizeDimUnit(localStorage.getItem(DIM_UNIT_KEY));
  } catch {
    return 'm';
  }
}

export function saveDimUnit(unit: DimUnit): void {
  try {
    localStorage.setItem(DIM_UNIT_KEY, unit);
  } catch {
    /* ignore */
  }
}

/** Formate une longueur en mètres dans l'unité choisie. */
export function formatDim(meters: number, unit: DimUnit = 'm'): string {
  const m = Number.isFinite(meters) ? meters : 0;
  if (unit === 'cm') return `${Math.round(m * 100)} cm`;
  if (unit === 'ft') {
    const totalIn = m * 39.3700787;
    const ft = Math.floor(totalIn / 12);
    const inch = Math.round(totalIn - ft * 12);
    return inch === 12 ? `${ft + 1}′ 0″` : `${ft}′ ${inch}″`;
  }
  return `${m.toFixed(2).replace('.', ',')} m`;
}

export interface PlanBox2D {
  id?: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface BoxDistance {
  /** Distance entre les centres. */
  center: number;
  /** Écart horizontal centre à centre. */
  dx: number;
  /** Écart vertical (profondeur) centre à centre. */
  dz: number;
  /** Plus petit jeu entre les bords (0 si les emprises se touchent ou se chevauchent). */
  gap: number;
  /** Distance diagonale entre les coins les plus proches (0 si contact). */
  diagonal: number;
}

/** Distance entre deux emprises rectangulaires alignées sur les axes du plan. */
export function boxDistance(a: PlanBox2D, b: PlanBox2D): BoxDistance {
  const dx = Math.abs(b.x - a.x);
  const dz = Math.abs(b.z - a.z);
  const gapX = Math.max(0, dx - (a.width + b.width) / 2);
  const gapZ = Math.max(0, dz - (a.depth + b.depth) / 2);
  const gap = Math.hypot(gapX, gapZ);
  return {
    center: Math.hypot(dx, dz),
    dx,
    dz,
    gap: Math.round(gap * 1000) / 1000,
    diagonal: gap
  };
}

/** Résumé lisible pour le panneau de sélection (deux éléments). */
export function dimensionSummary(a: PlanBox2D, b: PlanBox2D, unit: DimUnit = 'm'): string {
  const d = boxDistance(a, b);
  if (d.gap <= 0.001) {
    return `Éléments en contact ou superposés · entraxe ${formatDim(d.center, unit)}`;
  }
  return `Écart ${formatDim(d.gap, unit)} · entraxe ${formatDim(d.center, unit)} · diagonale ${formatDim(d.diagonal, unit)}`;
}
