// Catalogue : sous-familles de la bibliothèque, compteurs, tri et vignettes isométriques.
import type { FurnitureKind } from './types';
import type { FurnitureSpec } from './furniture';

export interface CatalogSubfamily {
  id: string;
  label: string;
  kinds: FurnitureKind[];
}

export const CATALOG_SUBFAMILIES: CatalogSubfamily[] = [
  { id: 'assise', label: 'Assise', kinds: ['armchair', 'sofa', 'pouf', 'stool'] },
  { id: 'tables', label: 'Tables', kinds: ['table', 'highTable', 'lowTable', 'sideTable'] },
  { id: 'bar', label: 'Bar & restauration', kinds: ['barCounter', 'cornerCounter', 'beerTower', 'chafingDish', 'iceBin', 'cakeStand', 'menuBoard', 'candyFloss', 'coffeeMachine', 'displayFridge', 'fridge', 'waterFountain'] },
  { id: 'scene', label: 'Scène', kinds: ['platform', 'stairs', 'truss', 'micStand', 'mixer', 'curtain', 'backdrop', 'discoBall', 'smokeMachine', 'logoProjector', 'projectionScreen'] },
  { id: 'vegetal', label: 'Végétal', kinds: ['flowerpot', 'bananaTree', 'bamboo', 'oliveTree', 'ficus', 'cactus', 'grasses', 'greenWall', 'trailingPlant', 'hangingPlanter', 'hedge', 'bush'] },
  { id: 'jeux', label: 'Jeux & animation', kinds: ['cornhole', 'jenga', 'photobooth', 'arcade', 'pingPong', 'prizeWheel'] },
  { id: 'decor', label: 'Déco & signalétique', kinds: ['frames', 'neon', 'clock', 'mirror', 'wallSticker', 'easel', 'urn', 'pictureRail'] },
  { id: 'sol', label: 'Sols', kinds: ['decking', 'gravel', 'slabs', 'curb'] },
  { id: 'exterieur', label: 'Extérieur', kinds: ['gazebo', 'marquee', 'vauban', 'bollard', 'streetLamp', 'fountain', 'roadSign'] },
  { id: 'accueil', label: 'Accueil & stand', kinds: ['brochureRack', 'mannequin', 'rack', 'posTerminal', 'screenWall', 'bin', 'extinguisher', 'stepStool', 'figure'] }
];

const KIND_SUBFAMILY = new Map<FurnitureKind, CatalogSubfamily>();
for (const sf of CATALOG_SUBFAMILIES) for (const k of sf.kinds) KIND_SUBFAMILY.set(k, sf);

export function subfamilyForKind(kind: FurnitureKind): CatalogSubfamily | null {
  return KIND_SUBFAMILY.get(kind) ?? null;
}

export function kindsForSubfamily(id: string): FurnitureKind[] {
  return CATALOG_SUBFAMILIES.find((s) => s.id === id)?.kinds ?? [];
}

export function countKindsBySubfamily(kinds: FurnitureKind[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const sf of CATALOG_SUBFAMILIES) out[sf.id] = 0;
  for (const k of kinds) {
    const sf = KIND_SUBFAMILY.get(k);
    if (sf) out[sf.id] = (out[sf.id] ?? 0) + 1;
  }
  return out;
}

export type CatalogSort = 'default' | 'size-desc' | 'size-asc' | 'date';

/** Tri de la bibliothèque : par défaut, par taille (emprise au sol) ou par date d'ajout (récents). */
export function sortCatalogKinds(
  kinds: FurnitureKind[],
  specs: Partial<Record<FurnitureKind, FurnitureSpec>>,
  sort: CatalogSort,
  recents: string[] = []
): FurnitureKind[] {
  if (sort === 'default') return kinds;
  if (sort === 'date') {
    const rank = new Map(recents.map((k, i) => [k, i]));
    return [...kinds].sort((a, b) => {
      const ra = rank.has(a) ? rank.get(a)! : 999;
      const rb = rank.has(b) ? rank.get(b)! : 999;
      return ra - rb;
    });
  }
  const area = (k: FurnitureKind) => {
    const d = specs[k]?.defaults;
    return d ? d.width * d.depth : 0;
  };
  return [...kinds].sort((a, b) =>
    sort === 'size-desc' ? area(b) - area(a) : area(a) - area(b)
  );
}

/** Vignette isométrique SVG (parallélépipède aux proportions et couleurs réelles de l'élément). */
export function isometricThumbSvg(spec: FurnitureSpec, size = 64): string {
  const { width, depth, height, color, accent } = spec.defaults;
  const maxDim = Math.max(width, depth, height, 0.2);
  const s = (size * 0.52) / maxDim;
  const w = width * s;
  const d = depth * s;
  const h = Math.max(4, height * s);
  const ox = size / 2 - (w - d) * 0.25;
  const oy = size * 0.74;
  const iso = (x: number, y: number, z: number) => ({
    x: ox + (x - z) * 0.866,
    y: oy + (x + z) * 0.5 - y
  });
  const p = (x: number, y: number, z: number) => {
    const pt = iso(x, y, z);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  };
  const top = [p(-w / 2, h, -d / 2), p(w / 2, h, -d / 2), p(w / 2, h, d / 2), p(-w / 2, h, d / 2)].join(' ');
  const left = [p(-w / 2, 0, -d / 2), p(-w / 2, h, -d / 2), p(-w / 2, h, d / 2), p(-w / 2, 0, d / 2)].join(' ');
  const right = [p(-w / 2, 0, d / 2), p(-w / 2, h, d / 2), p(w / 2, h, d / 2), p(w / 2, 0, d / 2)].join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><polygon points="${left}" fill="${accent}"/><polygon points="${right}" fill="${color}" stroke="rgba(0,0,0,.35)" stroke-width=".6"/><polygon points="${top}" fill="${color}" stroke="rgba(255,255,255,.25)" stroke-width=".6"/></svg>`;
}

export function isometricThumbDataUrl(spec: FurnitureSpec, size = 64): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(isometricThumbSvg(spec, size))}`;
}
