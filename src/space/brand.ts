import type { BrandPalette, FurnitureItem, SpaceProject } from './types';

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const BRAND_SLOT_LABELS = ['Principale', 'Secondaire', 'Fond', 'Accent'] as const;

export const DEFAULT_BRAND: BrandPalette = {
  colors: ['#ffc300', '#1b1814', '#f4efe4', '#8a6a3a'],
  applyToNew: false,
  logoDataUrl: null,
  fonts: { heading: 'Inter, sans-serif', body: 'Inter, sans-serif' }
};

/** Contrôle et borne une charte de marque relue d'un projet enregistré. */
export function sanitizeBrand(raw: unknown): BrandPalette {
  // logoDataUrl conservé ci-dessous s'il est présent
  const out: BrandPalette = {
    colors: [...DEFAULT_BRAND.colors] as BrandPalette['colors'],
    applyToNew: false,
    logoDataUrl: null,
    fonts: { ...DEFAULT_BRAND.fonts! }
  };
  if (!raw || typeof raw !== 'object') return out;
  const b = raw as { colors?: unknown; applyToNew?: unknown };
  if (Array.isArray(b.colors)) {
    for (let i = 0; i < 4; i += 1) {
      const c = b.colors[i];
      if (typeof c === 'string' && HEX_RE.test(c)) out.colors[i] = c.toLowerCase();
    }
  }
  out.applyToNew = b.applyToNew === true;
  const raw2 = raw as { logoDataUrl?: unknown; fonts?: unknown };
  out.logoDataUrl = typeof raw2.logoDataUrl === 'string' && raw2.logoDataUrl.startsWith('data:image/') ? raw2.logoDataUrl : null;
  const f = raw2.fonts as { heading?: unknown; body?: unknown } | undefined;
  out.fonts = {
    heading: typeof f?.heading === 'string' && f.heading.trim() ? f.heading.trim().slice(0, 60) : DEFAULT_BRAND.fonts!.heading,
    body: typeof f?.body === 'string' && f.body.trim() ? f.body.trim().slice(0, 60) : DEFAULT_BRAND.fonts!.body
  };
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


function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  if (!HEX_RE.test(hex)) return 0;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Rapport de contraste WCAG entre deux couleurs (1 à 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

export interface BrandContrastCheck {
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  aa: boolean;
  aaa: boolean;
}

/** Contrôles de contraste de la palette : principale, secondaire et accent sur le fond (et inversement). */
export function brandContrastChecks(brand: Pick<BrandPalette, 'colors'>): BrandContrastCheck[] {
  const [primary, secondary, bg, accent] = brand.colors;
  const pairs: Array<[string, string, string]> = [
    ['Principale sur fond', primary, bg],
    ['Secondaire sur fond', secondary, bg],
    ['Accent sur fond', accent, bg],
    ['Fond sur principale', bg, primary]
  ];
  return pairs.map(([label, fg, b]) => {
    const ratio = contrastRatio(fg, b);
    return { label, foreground: fg, background: b, ratio, aa: ratio >= 4.5, aaa: ratio >= 7 };
  });
}

/** Palette effective pour une vue enregistrée (surcharge éventuelle). */
export function brandForView(
  project: Pick<SpaceProject, 'brand' | 'views'>,
  viewId: string | null | undefined
): BrandPalette {
  const view = viewId ? (project.views ?? []).find((v) => v.id === viewId) : null;
  return view?.brandOverride ? sanitizeBrand(view.brandOverride) : sanitizeBrand(project.brand ?? DEFAULT_BRAND);
}

/** Applique la charte à tous les éléments teintables (kakémonos, bandeaux, mobilier). */
export function applyBrandToProject(project: SpaceProject, brand: BrandPalette): SpaceProject {
  const clean = sanitizeBrand(brand);
  return { ...project, brand: clean, freePanels: applyBrandToFreePanels(project.freePanels ?? [], brand),
    furniture: applyBrandToList(project.furniture ?? [], clean) };
}

/** Applique la palette de la charte à un panneau libre (structure et armature). */
export function applyBrandToFreePanel<T extends { surfaceColor?: string | null; frameColor?: string | null }>(
  panel: T,
  brand: BrandPalette
): T {
  return {
    ...panel,
    surfaceColor: brand.colors[0],
    frameColor: brand.colors[1]
  };
}

/** Applique la charte à une liste de panneaux libres. */
export function applyBrandToFreePanels<T extends { surfaceColor?: string | null; frameColor?: string | null }>(
  panels: T[],
  brand: BrandPalette
): T[] {
  return panels.map((panel) => applyBrandToFreePanel(panel, brand));
}
