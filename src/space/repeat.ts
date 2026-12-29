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
