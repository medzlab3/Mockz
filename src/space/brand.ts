import type { BrandPalette, FurnitureItem, SpaceProject } from './types';

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const BRAND_SLOT_LABELS = ['Principale', 'Secondaire', 'Fond', 'Accent'] as const;

export const DEFAULT_BRAND: BrandPalette = {
  colors: ['#ffc300', '#1b1814', '#f4efe4', '#8a6a3a'],
  applyToNew: false
};

/** Contrôle et borne une charte de marque relue d'un projet enregistré. */
export function sanitizeBrand(raw: unknown): BrandPalette {
  // logoDataUrl conservé ci-dessous s'il est présent
  const out: BrandPalette = { colors: [...DEFAULT_BRAND.colors] as BrandPalette['colors'], applyToNew: false };
  if (!raw || typeof raw !== 'object') return out;
  const b = raw as { colors?: unknown; applyToNew?: unknown };
  if (Array.isArray(b.colors)) {
    for (let i = 0; i < 4; i += 1) {
      const c = b.colors[i];
      if (typeof c === 'string' && HEX_RE.test(c)) out.colors[i] = c.toLowerCase();
    }
  }
  out.applyToNew = b.applyToNew === true;
  return out;
}

/** Applique la palette à un meuble : principale = couleur, secondaire = accent. */
export function applyBrandToItem(item: FurnitureItem, brand: BrandPalette): FurnitureItem {
  return {
    ...item,
    color: brand.colors[0],
    accent: brand.colors[1]
  };
}

/**
 * Crée ou met à jour un meuble neuf selon la charte du projet : la palette
 * s'applique automatiquement quand « teinter les nouveaux éléments » est actif.
 */
export function brandNewFurniture<T extends FurnitureItem>(
  project: Pick<SpaceProject, 'brand'>,
  item: T
): T {
  const brand = project.brand;
  if (!brand?.applyToNew) return item;
  return applyBrandToItem(item, brand) as T;
}

/** Applique la palette à une liste de meubles (sélection, tout l'espace). */
export function applyBrandToList(items: FurnitureItem[], brand: BrandPalette): FurnitureItem[] {
  return items.map((item) => applyBrandToItem(item, brand));
}

/** Décompte des meubles déjà aux couleurs de la charte. */
export function countBranded(items: FurnitureItem[], brand: BrandPalette): number {
  let n = 0;
  for (const item of items) {
    if (
      item.color.toLowerCase() === brand.colors[0].toLowerCase() &&
      item.accent.toLowerCase() === brand.colors[1].toLowerCase()
    ) {
      n += 1;
    }
  }
  return n;
}
