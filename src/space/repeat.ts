/** Transformations de plan réutilisées par la répétition en ligne, en cercle et le miroir. */
export interface RepeatItem {
  x: number;
  z: number;
  rotation: number;
}

export const REPEAT_MAX_COPIES = 24;
export const MIRROR_AXES = ['x', 'z'] as const;
export type MirrorAxis = (typeof MIRROR_AXES)[number];

/** Ramène un angle en radians dans [0, 2π[. */
export function normalizeAngle(rad: number): number {
  const twoPi = Math.PI * 2;
  return ((rad % twoPi) + twoPi) % twoPi;
}

/** Arrondi au centimètre sans -0 (comparaisons strictes et affichage). */
const round2 = (v: number) => {
  const r = Math.round(v * 100) / 100;
  return r === 0 ? 0 : r;
};

/**
 * Copies en ligne : chaque copie est décalée de (k × pasX, k × pasZ) pour
 * k = 1..copies. L'élément d'origine n'est pas renvoyé.
 */
export function repeatLinear<T extends RepeatItem>(
  items: T[],
  copies: number,
  stepX: number,
  stepZ: number
): T[] {
  const n = Math.max(0, Math.min(REPEAT_MAX_COPIES, Math.round(copies)));
  if (n === 0) return [];
  const out: T[] = [];
  for (let k = 1; k <= n; k += 1) {
    for (const it of items) {
      out.push({
        ...it,
        x: round2(it.x + stepX * k),
        z: round2(it.z + stepZ * k)
      });
    }
  }
  return out;
}

/**
 * Copies en cercle : `copies` exemplaires répartis sur un cercle de rayon
 * `radius` autour de `center`, à partir de `startDeg` (0° = vers +Z, sens
 * horaire du plan). `orient` = 'center' fait regarder chaque copie vers le centre.
 */
export function repeatCircular<T extends RepeatItem>(
  items: T[],
  copies: number,
  radius: number,
  startDeg: number,
  center: { x: number; z: number },
  orient: 'keep' | 'center' = 'keep'
): T[] {
  const n = Math.max(1, Math.min(REPEAT_MAX_COPIES, Math.round(copies)));
  const r = Math.max(0.1, radius);
  const out: T[] = [];
  for (let k = 0; k < n; k += 1) {
    const deg = startDeg + (k * 360) / n;
    const rad = (deg * Math.PI) / 180;
    const px = center.x + Math.sin(rad) * r;
    const pz = center.z + Math.cos(rad) * r;
    const facing = normalizeAngle(Math.atan2(center.x - px, center.z - pz));
    for (const it of items) {
      out.push({
        ...it,
        x: round2(px),
        z: round2(pz),
        rotation: orient === 'center' ? facing : it.rotation
      });
    }
  }
  return out;
}

/**
 * Copies symétriques par rapport à un axe passant par `center` :
 * - axis 'x' : miroir gauche/droite (x' = 2·cx − x, angle' = −angle) ;
 * - axis 'z' : miroir avant/arrière (z' = 2·cz − z, angle' = π − angle).
 * Les éléments d'origine ne sont pas modifiés.
 */
export function mirrorItems<T extends RepeatItem>(
  items: T[],
  axis: MirrorAxis,
  center: { x: number; z: number }
): T[] {
  return items.map((it) => {
    if (axis === 'x') {
      return {
        ...it,
        x: round2(2 * center.x - it.x),
        z: it.z,
        rotation: normalizeAngle(-it.rotation)
      };
    }
    return {
      ...it,
      x: it.x,
      z: round2(2 * center.z - it.z),
      rotation: normalizeAngle(Math.PI - it.rotation)
    };
  });
}

/** Centre de la boîte englobante d'une liste d'éléments (sélection). */
export function selectionCenter(
  items: Array<{ x: number; z: number; width: number; depth: number }>
): { x: number; z: number } {
  if (items.length === 0) return { x: 0, z: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const it of items) {
    minX = Math.min(minX, it.x - it.width / 2);
    maxX = Math.max(maxX, it.x + it.width / 2);
    minZ = Math.min(minZ, it.z - it.depth / 2);
    maxZ = Math.max(maxZ, it.z + it.depth / 2);
  }
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
}

/** Options d'une répétition en grille N × M depuis une sélection. */
export interface RepeatGridOptions {
  cols: number;
  rows: number;
  stepX: number;
  stepZ: number;
}

export const REPEAT_GRID_MAX_COLS = 12;

export function normalizeRepeatGrid(
  cols: number,
  rows: number
): { cols: number; rows: number } {
  const c = Math.max(1, Math.min(REPEAT_GRID_MAX_COLS, Math.round(Number(cols) || 1)));
  const r = Math.max(1, Math.min(REPEAT_GRID_MAX_COLS, Math.round(Number(rows) || 1)));
  if (c * r > 120) return { cols: Math.max(1, Math.floor(120 / r)), rows: r };
  return { cols: c, rows: r };
}

/**
 * Répète chaque élément sur une grille cols × rows avec un pas (stepX, stepZ),
 * sans dépasser REPEAT_MAX_COPIES copies par élément (la cellule d'origine est exclue).
 */
export function repeatGrid<T extends RepeatItem & { id: string; width: number; depth: number }>(
  items: T[],
  opts: RepeatGridOptions
): Array<T & { sourceId: string; col: number; row: number }> {
  const { cols, rows } = normalizeRepeatGrid(opts.cols, opts.rows);
  const stepX = Math.max(0.1, opts.stepX);
  const stepZ = Math.max(0.1, opts.stepZ);
  const out: Array<T & { sourceId: string; col: number; row: number }> = [];
  for (const item of items) {
    let added = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (c === 0 && r === 0) continue;
        if (added >= REPEAT_MAX_COPIES) break;
        out.push({
          ...item,
          id: `${item.id}-g${r}-${c}`,
          x: Math.round((item.x + c * stepX) * 100) / 100,
          z: Math.round((item.z + r * stepZ) * 100) / 100,
          sourceId: item.id,
          col: c,
          row: r
        });
        added += 1;
      }
    }
  }
  return out;
}

export interface RepeatBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Ne garde que les copies dont l'emprise reste dans l'enceinte (marge de 5 cm). */
export function repeatWithinBounds<T extends RepeatItem & { width: number; depth: number }>(
  copies: T[],
  bounds: RepeatBounds,
  margin = 0.05
): T[] {
  return copies.filter(
    (c) =>
      c.x - c.width / 2 >= bounds.minX + margin &&
      c.x + c.width / 2 <= bounds.maxX - margin &&
      c.z - c.depth / 2 >= bounds.minZ + margin &&
      c.z + c.depth / 2 <= bounds.maxZ - margin
  );
}

export interface RepeatPrefs {
  cols: number;
  rows: number;
  stepX: number;
  stepZ: number;
}

export const REPEAT_PREFS_KEY = 'mockz-plan-repeat-prefs';

export function loadRepeatPrefs(): RepeatPrefs {
  try {
    const raw = localStorage.getItem(REPEAT_PREFS_KEY);
    if (!raw) return { cols: 3, rows: 2, stepX: 1.5, stepZ: 1.5 };
    const p = JSON.parse(raw) as Partial<RepeatPrefs>;
    const grid = normalizeRepeatGrid(Number(p.cols) || 3, Number(p.rows) || 2);
    return {
      cols: grid.cols,
      rows: grid.rows,
      stepX: Math.max(0.1, Number(p.stepX) || 1.5),
      stepZ: Math.max(0.1, Number(p.stepZ) || 1.5)
    };
  } catch {
    return { cols: 3, rows: 2, stepX: 1.5, stepZ: 1.5 };
  }
}

export function saveRepeatPrefs(prefs: RepeatPrefs): void {
  try {
    localStorage.setItem(REPEAT_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}
