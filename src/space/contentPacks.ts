// ─────────────────────────────────────────────────────────────
//  Packs de contenus premium (achat à l'acte, déblocage par code).
//  Le mobilier et l'accueil restent gratuits ; les familles
//  spécialisées (bar, scène, extérieur, végétal, déco, jeux)
//  constituent les packs payants à l'unité.
// ─────────────────────────────────────────────────────────────

import type { FurnitureKind } from './types';
import type { Entitlements } from '../utils/plan';

export interface ContentPack {
  id: string;
  name: string;
  description: string;
  kinds: FurnitureKind[];
}

export const CONTENT_PACKS: ContentPack[] = [
  {
    id: 'food',
    name: 'Restauration & bar',
    description: 'Comptoir bar, tireuse, chafing dish, bac à glace, présentoir à gâteaux, ardoise, barbe à papa.',
    kinds: ['barCounter', 'beerTower', 'chafingDish', 'iceBin', 'cakeStand', 'menuBoard', 'candyFloss']
  },
  {
    id: 'stage',
    name: 'Scène & spectacle',
    description: 'Praticable, escalier, truss et lyres, micro, table de mixage, rideau, fond de scène, boule, fumée, projecteur, écran.',
    kinds: [
      'platform', 'stairs', 'truss', 'micStand', 'mixer', 'curtain', 'backdrop',
      'discoBall', 'smokeMachine', 'logoProjector', 'projectionScreen'
    ]
  },
  {
    id: 'outdoor',
    name: 'Extérieur & circulation',
    description: 'Tonnelle, chapiteau, barrières, potelets, lampadaire, haie, buisson, jardinière, platelage, gravier, dalles, bordure, fontaine, panneau.',
    kinds: [
      'gazebo', 'marquee', 'vauban', 'bollard', 'streetLamp', 'hedge', 'bush', 'hangingPlanter',
      'decking', 'gravel', 'slabs', 'curb', 'fountain', 'roadSign'
    ]
  },
  {
    id: 'green',
    name: 'Végétal',
    description: 'Bananier, bambou, olivier, ficus, cactus, graminées, mur végétal, plantes retombantes.',
    kinds: ['bananaTree', 'bamboo', 'oliveTree', 'ficus', 'cactus', 'grasses', 'greenWall', 'trailingPlant']
  },
  {
    id: 'decor',
    name: 'Déco murale & signalétique',
    description: 'Cadres, néon en lettres, horloge, miroir, stickers muraux, chevalet, urne.',
    kinds: ['frames', 'neon', 'clock', 'mirror', 'wallSticker', 'easel', 'urn']
  },
  {
    id: 'games',
    name: 'Jeux & animation',
    description: 'Cornhole, Jenga géant, photobooth, borne d’arcade, table de ping-pong, roue de la chance.',
    kinds: ['cornhole', 'jenga', 'photobooth', 'arcade', 'pingPong', 'prizeWheel']
  }
];

const KIND_TO_PACK = new Map<FurnitureKind, ContentPack>();
for (const pack of CONTENT_PACKS) {
  for (const kind of pack.kinds) KIND_TO_PACK.set(kind, pack);
}

export function packForKind(kind: FurnitureKind): ContentPack | null {
  return KIND_TO_PACK.get(kind) ?? null;
}

export function packById(id: string): ContentPack | null {
  return CONTENT_PACKS.find((p) => p.id === id) ?? null;
}

export function isKindUnlocked(
  kind: FurnitureKind,
  ent: Pick<Entitlements, 'pro' | 'packs'>
): boolean {
  const pack = packForKind(kind);
  if (!pack) return true;
  return ent.pro || ent.packs.includes(pack.id);
}

export function lockedKinds(ent: Pick<Entitlements, 'pro' | 'packs'>): FurnitureKind[] {
  if (ent.pro) return [];
  const out: FurnitureKind[] = [];
  for (const pack of CONTENT_PACKS) {
    if (!ent.packs.includes(pack.id)) out.push(...pack.kinds);
  }
  return out;
}

export function packCountLabel(pack: ContentPack): string {
  return `${pack.kinds.length} élément${pack.kinds.length > 1 ? 's' : ''}`;
}
