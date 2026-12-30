// ─────────────────────────────────────────────────────────────
//  Catalogue d'éléments à poser (mobilier, paillote, figuration)
// ─────────────────────────────────────────────────────────────

import {
  BaseFurnitureKind,
  CatalogKind,
  DecorStyle,
  FigureVariant,
  FreePanelItem,
  FurnitureItem,
  FurnitureKind,
  PailloteShape,
  PillarFaceBrand,
  TableShape,
  ArcheStyle,
  ArcheTop
} from './types';
import { CATALOG_LIMITS, CATALOG_ORDER, CATALOG_SPECS } from './catalogSpecs';

export interface FurnitureSpec {
  kind: FurnitureKind;
  label: string;
  hint: string;
  group: 'mobilier' | 'scene' | 'circulation' | 'decor';
  defaults: {
    width: number;
    depth: number;
    height: number;
    color: string;
    accent: string;
    tableShape?: TableShape;
    chairs?: number;
    levels?: number;
    variant?: FigureVariant;
    pailloteShape?: PailloteShape;
    decorStyle?: DecorStyle;
    posts?: number;
  };
}

const BASE_SPECS: Record<BaseFurnitureKind, FurnitureSpec> = {
  table: {
    kind: 'table',
    label: 'Table & chaises',
    hint: 'Plateau rectangulaire, rond ou ovale · chaises autour',
    group: 'mobilier',
    defaults: {
      width: 1.4,
      depth: 0.8,
      height: 0.75,
      color: '#d7b184',
      accent: '#2b241d',
      tableShape: 'rect',
      chairs: 4
    }
  },
  shelf: {
    kind: 'shelf',
    label: 'Étagère',
    hint: 'Bibliothèque ouverte, niveaux réglables',
    group: 'mobilier',
    defaults: { width: 1.2, depth: 0.4, height: 1.8, color: '#c79a63', accent: '#3a2c1f', levels: 4 }
  },
  counter: {
    kind: 'counter',
    label: 'Comptoir',
    hint: 'Accueil / caisse avec plateau',
    group: 'mobilier',
    defaults: { width: 1.6, depth: 0.6, height: 0.95, color: '#e9e0cd', accent: '#ffc300' }
  },
  vitrine: {
    kind: 'vitrine',
    label: 'Vitrine',
    hint: 'Présentoir vitré sur socle',
    group: 'mobilier',
    defaults: { width: 1.0, depth: 0.5, height: 1.6, color: '#26221c', accent: '#e5cf9a' }
  },
  cube: {
    kind: 'cube',
    label: 'Cube',
    hint: 'Cube plein, lettre ou logo sur toutes les faces',
    group: 'mobilier',
    defaults: { width: 0.6, depth: 0.6, height: 0.6, color: '#ffc300', accent: '#17130c' }
  },
  pillar: {
    kind: 'pillar',
    label: 'Pilier cube',
    hint: 'Cube haut de signalétique (lettre ou logo sur toutes les faces)',
    group: 'mobilier',
    defaults: { width: 0.5, depth: 0.5, height: 2.2, color: '#ffc300', accent: '#17130c' }
  },
  paillote: {
    kind: 'paillote',
    label: 'Paillote',
    hint: 'Kiosque à toit de paille sur poteaux — circulaire, carrée ou rectangulaire',
    group: 'scene',
    defaults: {
      width: 2.6,
      depth: 2.6,
      height: 2.9,
      color: '#c9a35a',
      accent: '#6b4a2f',
      pailloteShape: 'round'
    }
  },
  bike: {
    kind: 'bike',
    label: 'Vélo',
    hint: 'Vélo exposé sur pied',
    group: 'scene',
    defaults: { width: 1.75, depth: 0.55, height: 1.05, color: '#ffc300', accent: '#1d1b18' }
  },
  foosball: {
    kind: 'foosball',
    label: 'Babyfoot',
    hint: 'Table de babyfoot sur pieds',
    group: 'scene',
    defaults: { width: 1.5, depth: 0.82, height: 0.9, color: '#7a4a2b', accent: '#2f7d46' }
  },
  swing: {
    kind: 'swing',
    label: 'Balançoire 2 places',
    hint: 'Balançoire banc 2 places sur portique bois',
    group: 'scene',
    defaults: { width: 2.2, depth: 1.3, height: 2.2, color: '#c9a35a', accent: '#2f7d46' }
  },
  figure: {
    kind: 'figure',
    label: 'Figurant',
    hint: 'Silhouette (femme, homme, enfant, ado) — pagne, boubou ou tenue décontractée',
    group: 'scene',
    defaults: {
      width: 0.55,
      depth: 0.5,
      height: 1.72,
      color: '#e0762c',
      accent: '#1f8a8a',
      variant: 'woman'
    }
  },
  flowerpot: {
    kind: 'flowerpot',
    label: 'Pot de fleurs',
    hint: 'Pot rond, bac carré ou jardinière fleurie',
    group: 'decor',
    defaults: {
      width: 0.6,
      depth: 0.6,
      height: 1.15,
      color: '#b5653c',
      accent: '#3f8a4f',
      decorStyle: 'round'
    }
  },
  lamp: {
    kind: 'lamp',
    label: 'Lumière',
    hint: 'Lampadaire ou projecteur sur pied',
    group: 'decor',
    defaults: {
      width: 0.5,
      depth: 0.5,
      height: 1.7,
      color: '#2b241d',
      accent: '#ffd66b',
      decorStyle: 'floor'
    }
  },
  garland: {
    kind: 'garland',
    label: 'Guirlande',
    hint: 'Lumineuse, fanions ou végétale — tendue d’un point à l’autre',
    group: 'decor',
    defaults: {
      width: 3.2,
      depth: 0.35,
      height: 2.8,
      color: '#3b2f1f',
      accent: '#ffc300',
      decorStyle: 'lights'
    }
  },
  kakemono: {
    kind: 'kakemono',
    label: 'Kakémono',
    hint: 'Toile verticale avec visuel : sur pied, roll-up, en X ou murale',
    group: 'decor',
    defaults: {
      width: 0.85,
      depth: 0.5,
      height: 2.0,
      color: '#f4efe4',
      accent: '#2b241d',
      decorStyle: 'round'
    }
  },
  banner: {
    kind: 'banner',
    label: 'Logo suspendu',
    hint: 'Image ou logo tendu entre deux points',
    group: 'decor',
    defaults: {
      width: 1.6,
      depth: 2.2,
      height: 0.8,
      color: '#f4efe4',
      accent: '#2b241d'
    }
  },
  buffet: {
    kind: 'buffet',
    label: 'Buffet',
    hint: 'Comptoir long habillé d’une nappe, pour le service et la restauration',
    group: 'mobilier',
    defaults: {
      width: 3.2,
      depth: 0.75,
      height: 0.95,
      color: '#c8102e',
      accent: '#ffc300'
    }
  },
  barrier: {
    kind: 'barrier',
    label: 'Barrière avec visuels',
    hint: 'Barrière basse imprimée sur ses deux faces, pour guider le public',
    group: 'circulation',
    defaults: {
      width: 3.2,
      depth: 0.28,
      height: 0.95,
      color: '#ffc300',
      accent: '#17130c'
    }
  },
  sign: {
    kind: 'sign',
    label: 'Lettrage lumineux',
    hint: 'Lettres lumineuses sur mâts fins, texte et couleur réglables',
    group: 'decor',
    defaults: {
      width: 2.4,
      depth: 0.14,
      height: 2.6,
      color: '#ffc300',
      accent: '#17130c'
    }
  },
  arche: {
    kind: 'arche',
    label: 'Arche d’entrée',
    hint: 'Portique oriental à colonnes, arche brisée et lettrage lumineux',
    group: 'scene',
    defaults: {
      width: 3,
      depth: 0.55,
      height: 3.3,
      color: '#17130c',
      accent: '#ffc300'
    }
  },
  star: {
    kind: 'star',
    label: 'Logo lumineux',
    hint: 'Logo ou visuel SVG découpé et extrudé en volume lumineux, posé au sol ou sur mât',
    group: 'decor',
    defaults: {
      width: 1.4,
      depth: 0.22,
      height: 2.0,
      color: '#ffc300',
      accent: '#17130c'
    }
  },
  carpet: {
    kind: 'carpet',
    label: 'Tapis',
    hint: 'Tapis de sol posé à l’entrée, longueur réglable',
    group: 'circulation',
    defaults: { width: 1.6, depth: 3, height: 0.015, color: '#8f2f2a', accent: '#ffc300' }
  },
  stanchion: {
    kind: 'stanchion',
    label: 'Barrière cordes',
    hint: 'Piliers à corde rouge pour faire circuler le public',
    group: 'circulation',
    defaults: {
      width: 2.4,
      depth: 0.4,
      height: 0.95,
      color: '#c9a54a',
      accent: '#c0392b',
      posts: 4
    }
  },
  bench: {
    kind: 'bench',
    label: 'Banc',
    hint: 'Banc à lattes avec dossier, pour asseoir ou meubler',
    group: 'mobilier',
    defaults: { width: 1.6, depth: 0.6, height: 0.85, color: '#b9895a', accent: '#2b241d' }
  },
  stage: {
    kind: 'stage',
    label: 'Estrade',
    hint: 'Estrade / podium avec marche et nez de marche contrasté',
    group: 'scene',
    defaults: { width: 3.2, depth: 2, height: 0.4, color: '#1e1b17', accent: '#ffc300' }
  },
  screen: {
    kind: 'screen',
    label: 'Écran LED',
    hint: 'Mur d’images autoportant sur pieds, dalle légèrement lumineuse',
    group: 'scene',
    defaults: { width: 2.6, depth: 0.4, height: 2, color: '#11161c', accent: '#2b241d' }
  },
  speaker: {
    kind: 'speaker',
    label: 'Enceinte sono',
    hint: 'Enceinte sur caisson, pour la sonorisation d’un stand ou d’une scène',
    group: 'scene',
    defaults: { width: 0.6, depth: 0.55, height: 1.6, color: '#1f1d1b', accent: '#ffc300' }
  },
  plant: {
    kind: 'plant',
    label: 'Grande plante',
    hint: 'Plante en pot haut, grandes feuilles — pour habiller un angle ou un pied de stand',
    group: 'decor',
    defaults: { width: 0.8, depth: 0.8, height: 1.6, color: '#d7c7ac', accent: '#3f7d46' }
  },
  bouquet: {
    kind: 'bouquet',
    label: 'Bouquet de fleurs',
    hint: 'Composition florale en vase haut, pour une table ou un accueil',
    group: 'decor',
    defaults: { width: 0.5, depth: 0.5, height: 1.1, color: '#efe6d2', accent: '#e05a7a' }
  },
  tree: {
    kind: 'tree',
    label: 'Arbre',
    hint: 'Arbre à tronc et houppier feuillu, pour un espace extérieur ou une scène',
    group: 'decor',
    defaults: { width: 2.4, depth: 2.4, height: 3.4, color: '#6b4a2f', accent: '#3f7d46' }
  },
  palm: {
    kind: 'palm',
    label: 'Palmier',
    hint: 'Palmier à tronc segmenté et palmes retombantes',
    group: 'decor',
    defaults: { width: 2, depth: 2, height: 3.6, color: '#8a6a45', accent: '#3d8a4f' }
  },
  parasol: {
    kind: 'parasol',
    label: 'Parasol',
    hint: 'Parasol sur mât et socle, toile conique — pour un coin terrasse ou terrasse food',
    group: 'decor',
    defaults: { width: 2.4, depth: 2.4, height: 2.5, color: '#e9e0cd', accent: '#6b4a2f' }
  },
  road: {
    kind: 'road',
    label: 'Route',
    hint: 'Chaussée bitumée avec rives et axe pointillé, à poser au sol',
    group: 'circulation',
    defaults: { width: 3.5, depth: 8, height: 0.02, color: '#2f3134', accent: '#f4efe4' }
  },
  pavement: {
    kind: 'pavement',
    label: 'Pavés',
    hint: 'Pavés autobloquants en deux teintes, pour une allée ou un parvis',
    group: 'circulation',
    defaults: { width: 3, depth: 4, height: 0.04, color: '#8d8578', accent: '#5f594f' }
  },
  grass: {
    kind: 'grass',
    label: 'Gazon',
    hint: 'Pelouse synthétique tondue en bandes, pour un espace extérieur',
    group: 'circulation',
    defaults: { width: 3, depth: 4, height: 0.03, color: '#3f7d46', accent: '#356c3d' }
  }
};

/** Catalogue complet : historique + catalogue étendu (phase 5). */
export const FURNITURE_SPECS: Record<FurnitureKind, FurnitureSpec> = {
  ...BASE_SPECS,
  ...CATALOG_SPECS
};

export const FURNITURE_ORDER: FurnitureKind[] = [
  'table',
  'shelf',
  'counter',
  'vitrine',
  'cube',
  'pillar',
  'buffet',
  'bench',
  'paillote',
  'arche',
  'stage',
  'screen',
  'speaker',
  'bike',
  'foosball',
  'swing',
  'figure',
  'flowerpot',
  'plant',
  'bouquet',
  'tree',
  'palm',
  'parasol',
  'lamp',
  'garland',
  'kakemono',
  'banner',
  'sign',
  'star',
  'carpet',
  'road',
  'pavement',
  'grass',
  'stanchion',
  'barrier',
  ...CATALOG_ORDER
];

export const PILLAR_FACE_LABELS = ['Avant', 'Droite', 'Arrière', 'Gauche'] as const;

/** Tailles réelles (m) de chaque silhouette de figurant. */
export const FIGURE_VARIANTS: Record<
  FigureVariant,
  { label: string; width: number; depth: number; height: number }
> = {
  woman: { label: 'Femme', width: 0.55, depth: 0.5, height: 1.72 },
  man: { label: 'Homme', width: 0.6, depth: 0.52, height: 1.78 },
  child: { label: 'Enfant', width: 0.42, depth: 0.36, height: 1.15 },
  teen: { label: 'Ado', width: 0.5, depth: 0.42, height: 1.55 },
  girl: { label: 'Fille', width: 0.4, depth: 0.34, height: 1.12 },
  boy: { label: 'Garçon', width: 0.42, depth: 0.36, height: 1.16 },
  senior: { label: 'Personne âgée', width: 0.56, depth: 0.56, height: 1.62 },
  wheelchair: { label: 'Fauteuil roulant', width: 0.74, depth: 0.9, height: 1.08 },
  waiter: { label: 'Serveur', width: 0.62, depth: 0.56, height: 1.76 },
  bartender: { label: 'Barman', width: 0.58, depth: 0.52, height: 1.78 },
  security: { label: 'Agent de sécurité', width: 0.66, depth: 0.54, height: 1.82 },
  host: { label: 'Hôtesse', width: 0.56, depth: 0.5, height: 1.7 },
  photographer: { label: 'Photographe', width: 0.62, depth: 0.56, height: 1.74 },
  stroller: { label: 'Poussette', width: 0.64, depth: 0.95, height: 0.98 },
  couple: { label: 'Couple', width: 1.16, depth: 0.55, height: 1.78 },
  group: { label: 'Groupe (3)', width: 1.9, depth: 0.6, height: 1.78 },
  group4: { label: 'Groupe (4)', width: 2.55, depth: 0.65, height: 1.78 },
  group5: { label: 'Groupe (5)', width: 3.15, depth: 0.65, height: 1.78 },
  group6: { label: 'Groupe (6)', width: 3.75, depth: 0.65, height: 1.78 },
  wheelchairCompanion: { label: 'Fauteuil + accompagnant', width: 1.5, depth: 0.95, height: 1.78 }
};

/** Variantes de figurants dessinées par le constructeur de rôles (phase 5). */
export const ROLE_FIGURE_VARIANTS: FigureVariant[] = [
  'girl',
  'boy',
  'senior',
  'wheelchair',
  'waiter',
  'bartender',
  'security',
  'host',
  'photographer',
  'stroller',
  'couple',
  'group'
];

export function isRoleFigureVariant(variant: FigureVariant): boolean {
  return ROLE_FIGURE_VARIANTS.includes(variant);
}

/** Nombre de personnes représentées par un figurant (couple = 2, groupe = 3, poussette = 0). */
export function figureHeadcount(variant: FigureVariant | undefined): number {
  if (variant === 'couple') return 2;
  if (variant === 'group') return 3;
  if (variant === 'group4') return 4;
  if (variant === 'group5') return 5;
  if (variant === 'group6') return 6;
  if (variant === 'wheelchairCompanion') return 2;
  if (variant === 'stroller') return 0;
  return 1;
}

export function figureVariantPreset(variant: FigureVariant): {
  width: number;
  depth: number;
  height: number;
} {
  return FIGURE_VARIANTS[variant] ?? FIGURE_VARIANTS.woman;
}

export function makePillarFaceBrand(text = 'A'): PillarFaceBrand {
  return { mode: 'none', text, assetId: null };
}

/**
 * Normalise les 4 faces latérales d'un pilier. Les anciens piliers (marquage
 * global `brandMode`) sont convertis en 4 faces identiques ; les nouveaux
 * piliers sans `faceBrands` démarrent sans marquage.
 */
export function pillarFaceBrands(item: FurnitureItem): PillarFaceBrand[] {
  const legacyMode = item.faceBrands ? 'none' : (item.brandMode ?? 'none');
  const legacyText = item.faceBrands ? 'A' : (item.brandText ?? 'A');
  const legacyAsset = item.faceBrands ? null : (item.brandAssetId ?? null);
  const source = Array.isArray(item.faceBrands) ? item.faceBrands : [];
  return Array.from({ length: 4 }, (_, i) => {
    const f = source[i];
    if (!f) {
      return {
        mode: legacyMode,
        text: (legacyText || 'A').toUpperCase().slice(0, 6),
        assetId: legacyAsset
      };
    }
    return {
      mode: f.mode === 'letter' || f.mode === 'logo' ? f.mode : 'none',
      text: (f.text ?? 'A').toUpperCase().slice(0, 6),
      assetId: f.assetId ?? null
    };
  });
}

export function createFurnitureItem(
  kind: FurnitureKind,
  id: string,
  x = 0,
  z = 0,
  rotation = 0
): FurnitureItem {
  const spec = FURNITURE_SPECS[kind];
  const d = spec.defaults;
  return {
    id,
    kind,
    x,
    z,
    rotation,
    width: d.width,
    depth: d.depth,
    height: d.height,
    color: d.color,
    accent: d.accent,
    ...(d.tableShape ? { tableShape: d.tableShape } : {}),
    ...(d.chairs !== undefined ? { chairs: d.chairs } : {}),
    ...(d.levels !== undefined ? { levels: d.levels } : {}),
    ...(d.variant ? { variant: d.variant } : {}),
    ...(d.pailloteShape ? { pailloteShape: d.pailloteShape } : {}),
    ...(d.decorStyle ? { decorStyle: d.decorStyle } : {}),
    ...(kind === 'kakemono' ||
    kind === 'banner' ||
    kind === 'barrier' ||
    kind === 'star' ||
    kind === 'arche' ||
    kind === 'carpet'
      ? { decorAssetId: null }
      : {}),
    ...(kind === 'sign' || kind === 'arche' ? { brandText: 'MARQUE' } : {}),
    ...(kind === 'neon' ? { brandText: 'OUVERT' } : {}),
    ...(kind === 'stage' ? { stageShape: 'rect' as const } : {}),
    ...(kind === 'counter' ? { counterShape: 'rect' as const } : {}),
    ...(kind === 'grass' ? { grassBorder: false } : {}),
    ...(kind === 'kakemono' ? { kakemonoDouble: false } : {}),
    ...(kind === 'sign' || kind === 'arche' || kind === 'star'
      ? { support: true, verso: true }
      : {}),
    ...(kind === 'arche'
      ? {
          archeStyle: 'orientale' as ArcheStyle,
          archeTop: 'text' as ArcheTop,
          archeSvgAssetId: null
        }
      : {}),
    ...(d.posts !== undefined ? { posts: d.posts } : {}),
    ...(kind === 'cube' || kind === 'pillar'
      ? { brandMode: 'none' as const, brandText: kind === 'pillar' ? 'A' : 'M', brandAssetId: null }
      : {}),
    ...(kind === 'pillar'
      ? { faceBrands: Array.from({ length: 4 }, () => makePillarFaceBrand('A')) }
      : {}),
    label: spec.label
  };
}

export function createFreePanelItem(
  id: string,
  x = 0,
  z = 0,
  rotation = 0
): FreePanelItem {
  return {
    id,
    x,
    z,
    rotation,
    elevation: 0,
    width: 1.2,
    height: 1.4,
    depth: 0.05,
    material: 'pvc',
    trim: 'alu',
    visual: null,
    outerVisual: null,
    label: 'Panneau libre'
  };
}

/** Bornes de taille par type (m). */
export function furnitureLimits(kind: FurnitureKind): {
  minW: number;
  maxW: number;
  minD: number;
  maxD: number;
  minH: number;
  maxH: number;
} {
  const catalogLimits = CATALOG_LIMITS[kind as CatalogKind];
  if (catalogLimits) return catalogLimits;
  switch (kind) {
    case 'table':
      return { minW: 0.6, maxW: 3.6, minD: 0.6, maxD: 2.2, minH: 0.55, maxH: 1.15 };
    case 'figure':
      return { minW: 0.3, maxW: 1.2, minD: 0.3, maxD: 1.2, minH: 0.9, maxH: 2.1 };
    case 'bike':
      return { minW: 1.1, maxW: 2.6, minD: 0.25, maxD: 0.9, minH: 0.7, maxH: 1.5 };
    case 'paillote':
      return { minW: 1.6, maxW: 6, minD: 1.6, maxD: 6, minH: 1.9, maxH: 5 };
    case 'foosball':
      return { minW: 1.0, maxW: 2.2, minD: 0.55, maxD: 1.2, minH: 0.65, maxH: 1.15 };
    case 'cube':
      return { minW: 0.2, maxW: 2.5, minD: 0.2, maxD: 2.5, minH: 0.2, maxH: 2.5 };
    case 'pillar':
      return { minW: 0.2, maxW: 1.5, minD: 0.2, maxD: 1.5, minH: 0.2, maxH: 5 };
    case 'carpet':
      return { minW: 0.4, maxW: 8, minD: 0.3, maxD: 20, minH: 0.005, maxH: 0.05 };
    case 'stanchion':
      return { minW: 0.8, maxW: 8, minD: 0.2, maxD: 1, minH: 0.3, maxH: 1.4 };
    case 'buffet':
      return { minW: 1.2, maxW: 8, minD: 0.45, maxD: 1.2, minH: 0.7, maxH: 1.2 };
    case 'barrier':
      return { minW: 1, maxW: 6, minD: 0.2, maxD: 0.9, minH: 0.6, maxH: 1.4 };
    case 'sign':
      return { minW: 0.8, maxW: 8, minD: 0.05, maxD: 0.8, minH: 0.8, maxH: 4.5 };
    case 'arche':
      return { minW: 1.6, maxW: 6, minD: 0.25, maxD: 1.5, minH: 2.2, maxH: 6 };
    case 'star':
      return { minW: 0.4, maxW: 4, minD: 0.06, maxD: 0.8, minH: 0.4, maxH: 4.5 };
    case 'swing':
      return { minW: 1.4, maxW: 3.6, minD: 0.9, maxD: 2.2, minH: 1.7, maxH: 3 };
    case 'flowerpot':
      return { minW: 0.2, maxW: 3.2, minD: 0.2, maxD: 3.2, minH: 0.3, maxH: 4.5 };
    case 'lamp':
      return { minW: 0.15, maxW: 2.2, minD: 0.15, maxD: 2.2, minH: 0.4, maxH: 6 };
    case 'garland':
      return { minW: 0.8, maxW: 16, minD: 0.05, maxD: 1.5, minH: 0.4, maxH: 10 };
    case 'kakemono':
      return { minW: 0.3, maxW: 4.5, minD: 0.2, maxD: 1.5, minH: 0.8, maxH: 5 };
    case 'banner':
      return { minW: 0.4, maxW: 10, minD: 0.2, maxD: 6, minH: 0.25, maxH: 4 };
    case 'shelf':
      return { minW: 0.5, maxW: 3.5, minD: 0.2, maxD: 0.8, minH: 0.6, maxH: 3.2 };
    case 'vitrine':
      return { minW: 0.5, maxW: 2.5, minD: 0.3, maxD: 1.2, minH: 0.9, maxH: 2.5 };
    case 'bench':
      return { minW: 0.8, maxW: 3.2, minD: 0.4, maxD: 1.0, minH: 0.45, maxH: 1.25 };
    case 'stage':
      return { minW: 1.4, maxW: 12, minD: 1.0, maxD: 8, minH: 0.1, maxH: 1.2 };
    case 'screen':
      return { minW: 0.8, maxW: 8, minD: 0.15, maxD: 1.2, minH: 0.8, maxH: 5.5 };
    case 'speaker':
      return { minW: 0.3, maxW: 1.6, minD: 0.3, maxD: 1.2, minH: 0.5, maxH: 3.2 };
    case 'plant':
      return { minW: 0.3, maxW: 2.4, minD: 0.3, maxD: 2.4, minH: 0.4, maxH: 4.5 };
    case 'bouquet':
      return { minW: 0.2, maxW: 1.4, minD: 0.2, maxD: 1.4, minH: 0.3, maxH: 2.4 };
    case 'tree':
      return { minW: 0.8, maxW: 6, minD: 0.8, maxD: 6, minH: 1.2, maxH: 9 };
    case 'palm':
      return { minW: 0.8, maxW: 5, minD: 0.8, maxD: 5, minH: 1.5, maxH: 9 };
    case 'parasol':
      return { minW: 1.2, maxW: 4.5, minD: 1.2, maxD: 4.5, minH: 1.6, maxH: 3.8 };
    case 'road':
      return { minW: 1.5, maxW: 12, minD: 1.5, maxD: 30, minH: 0.01, maxH: 0.08 };
    case 'pavement':
      return { minW: 0.6, maxW: 15, minD: 0.6, maxD: 25, minH: 0.01, maxH: 0.1 };
    case 'grass':
      return { minW: 0.6, maxW: 20, minD: 0.6, maxD: 20, minH: 0.01, maxH: 0.08 };
    default:
      return { minW: 0.6, maxW: 4, minD: 0.4, maxD: 1.4, minH: 0.6, maxH: 1.4 };
  }
}

/** Palette rapide pour meubles & figurations. */
export const FURNITURE_COLORS: string[] = [
  '#ffc300',
  '#e0762c',
  '#c9a35a',
  '#d7b184',
  '#e9e0cd',
  '#2f7d46',
  '#1f8a8a',
  '#b23a2f',
  '#26221c',
  '#f4efe4'
];
